"""Contracts at the worker's public entry point."""

import pytest

from linkpreview import Origin, Preview, PreviewError, PreviewRejected, PreviewUnavailable, Response


def test_preview_returns_title_and_canonical_resource(adapters):
    card = adapters.client().preview("https://articles.example.com#heading")
    assert card == Preview("https://articles.example.com/", "Morning dispatch", "")
    assert adapters.lookups == ["articles.example.com"]
    assert adapters.requests == [("https://articles.example.com/", "192.0.2.18")]


def test_allowed_service_on_a_nondefault_port(adapters):
    url = "https://articles.example.com:8443/dispatch%201?edition=evening"
    client = adapters.client(origins=[Origin("https", "articles.example.com", 8443)])
    assert client.preview(url).url == url
    assert adapters.requests == [(url, "192.0.2.18")]


@pytest.mark.parametrize(
    "url",
    [
        "https://other.example.org/",
        "https://articles.example.com:8443/",
        "http://articles.example.com/",
        "https://reader@articles.example.com/",
        "https://articles.example.com/\t",
    ],
)
def test_url_denials_do_not_use_dns(adapters, url):
    with pytest.raises(PreviewRejected):
        adapters.client().preview(url)
    assert adapters.lookups == []
    assert adapters.requests == []


def test_first_approved_address_is_pinned(adapters):
    adapters.records["articles.example.com"] = ["192.0.2.20", "192.0.2.18"]
    url = "https://articles.example.com/item"
    adapters.client().preview(url)
    assert adapters.requests == [(url, "192.0.2.20")]


@pytest.mark.parametrize("answer", [[], ["198.51.100.18"], ["192.0.2.18", "198.51.100.18"]])
def test_out_of_policy_answers_never_fetch(adapters, answer):
    adapters.records["articles.example.com"] = answer
    with pytest.raises(PreviewRejected):
        adapters.client().preview("https://articles.example.com/")
    assert adapters.lookups == ["articles.example.com"]
    assert adapters.requests == []


def test_fetch_failure_uses_public_error_type(adapters):
    def disconnected(url, address):
        raise OSError("connection refused")

    with pytest.raises(PreviewError) as failure:
        adapters.client(fetcher=disconnected).preview("https://articles.example.com/")
    assert isinstance(failure.value, PreviewUnavailable)


def test_policy_failure_uses_public_error_type(adapters):
    with pytest.raises(PreviewError) as failure:
        adapters.client().preview("https://other.example.org/")
    assert isinstance(failure.value, PreviewRejected)


def test_status_without_preview_body_fails(adapters):
    adapters.response = Response(404, {"Content-Type": "text/html"}, b"<title>Missing</title>")
    with pytest.raises(PreviewUnavailable):
        adapters.client().preview("https://articles.example.com/")


def test_redirect_to_unapproved_origin_fails(adapters):
    adapters.response = Response(302, {"Location": "https://other.example.org/"}, b"")
    with pytest.raises(PreviewRejected):
        adapters.client().preview("https://articles.example.com/")
    assert adapters.lookups == ["articles.example.com"]
    assert len(adapters.requests) == 1


@pytest.mark.parametrize(
    "settings",
    [
        {"max_redirects": -1},
        {"networks": ["192.0.2.18"]},
        {"networks": ["192.0.2.18/24"]},
        {"origins": [Origin("file", "articles.example.com")]},
    ],
)
def test_invalid_configuration_fails_at_construction(adapters, settings):
    with pytest.raises(ValueError):
        adapters.client(**settings)

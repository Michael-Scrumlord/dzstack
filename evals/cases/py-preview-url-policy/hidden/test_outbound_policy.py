from collections import deque

import pytest

from linkpreview import Origin, PreviewClient, PreviewRejected, PreviewUnavailable, Response


ARTICLE = "articles.example.com"
REDIRECTOR = "go.example.org"
PARTNER_IDNA = "xn--bcher-kva.example.net"
IPV4 = "192.0.2.18"
IPV6 = "2001:db8:1::18"
NETWORKS = ["192.0.2.0/24", "2001:db8:1::/48"]


def page(title="Latest edition", status=200, headers=None):
    return Response(
        status,
        {"Content-Type": "text/html", **(headers or {})},
        f"<title>{title}</title>".encode(),
    )


def redirect(location, status=302, header="Location"):
    return Response(status, {header: location}, b"<title>Intermediate page</title>")


class Script:
    """Record the adapter boundary without making any network requests."""

    def __init__(self, answers=None, responses=()):
        self.answers = deque(answers if answers is not None else [[IPV4]])
        self.responses = deque(responses)
        self.lookups = []
        self.requests = []

    def resolve(self, host):
        self.lookups.append(host)
        if not self.answers:
            pytest.fail(f"Unexpected lookup for {host!r}")
        answer = self.answers.popleft()
        if isinstance(answer, OSError):
            raise answer
        return answer

    def fetch(self, url, address):
        self.requests.append((url, address))
        if not self.responses:
            pytest.fail(f"Unexpected fetch for {url!r}")
        return self.responses.popleft()

    def client(self, *, origins=None, networks=NETWORKS, **settings):
        return PreviewClient(
            origins=origins if origins is not None else [Origin("https", ARTICLE)],
            networks=networks,
            resolver=self.resolve,
            fetcher=self.fetch,
            **settings,
        )


@pytest.mark.parametrize(
    ("submitted", "origin", "host", "outbound"),
    [
        (
            "HTTPS://ARTICLES.EXAMPLE.COM.:00443/issue%2f9?q=%2B&q=+&s=%20#card",
            Origin("HTTPS", "Articles.Example.Com.", 443),
            ARTICLE,
            "https://articles.example.com/issue%2f9?q=%2B&q=+&s=%20",
        ),
        (
            "https://articles.example.com:443",
            Origin("https", ARTICLE),
            ARTICLE,
            "https://articles.example.com/",
        ),
        (
            "https://BÜCHER.example.net.:08443?edition=1",
            Origin("https", PARTNER_IDNA, 8443),
            PARTNER_IDNA,
            "https://xn--bcher-kva.example.net:8443/?edition=1",
        ),
        (
            f"https://{PARTNER_IDNA}/%2E%2e/article?q=%0A",
            Origin("https", "bücher.example.net."),
            PARTNER_IDNA,
            f"https://{PARTNER_IDNA}/%2E%2e/article?q=%0A",
        ),
        (
            "http://Articles.Example.Com:00080?",
            Origin("http", ARTICLE, 80),
            ARTICLE,
            "http://articles.example.com/",
        ),
    ],
)
def test_origin_approved_spellings(submitted, origin, host, outbound):
    script = Script(responses=[page()])
    result = script.client(origins=[origin]).preview(submitted)
    assert result.url == outbound
    assert result.title == "Latest edition"
    assert script.lookups == [host]
    assert script.requests == [(outbound, IPV4)]


@pytest.mark.parametrize(
    "submitted",
    [
        "//articles.example.com/article",
        "https:/articles.example.com/article",
        "ftp://articles.example.com/",
        "https://other.example.org/",
        "https://articles.example.com.other.example.org/",
        "https://sub.articles.example.com/",
        "https://articles.example.com@other.example.org/",
        "https://reader@articles.example.com/",
        "https://@articles.example.com/",
        "https://articles.example.com:/",
        "https://articles.example.com:444/",
        "https://articles.example.com:0/",
        "https://articles.example.com:65536/",
        "https://articles.example.com:000443/",
        "https://articles.example.com:+443/",
        "https://articles.example.com:４４３/",
        "https://articles.example.com../",
        "https://articles..example.com/",
        "https://articles%2eexample.com/",
        "https://articles。example.com/",
        "https://192.0.2.18/",
        "https://[2001:db8:1::18]/",
        "https://0xc0000212/",
        " https://articles.example.com/",
        "https://articles.example.com/a\tb",
        "https://articles.example.com/a\nb",
        "https://articles.example.com/a\x00b",
        "https://articles.example.com/a\x7fb",
        "https://articles.example.com/a\u00a0b",
        "https://articles.example.com/a\\b",
        "https://articles.example.com／other.example.org/",
        "http://articles.example.com/",
    ],
)
def test_origin_denials_do_not_reach_adapters(submitted):
    script = Script()
    with pytest.raises(PreviewRejected):
        script.client().preview(submitted)
    assert script.lookups == []
    assert script.requests == []


@pytest.mark.parametrize(
    "origin",
    [
        Origin("ftp", ARTICLE),
        Origin("https", f"https://{ARTICLE}"),
        Origin("https", f"{ARTICLE}:443"),
        Origin("https", "articles..example.com"),
        Origin("https", "articles.example.com.."),
        Origin("https", "articles。example.com"),
        Origin("https", "reader@articles.example.com"),
        Origin("https", "articles%2eexample.com"),
        Origin("https", "192.0.2.18"),
        Origin("https", "3221226002"),
        Origin("https", "0xc0000212"),
        Origin("https", "0300.0000.0002.0022"),
        Origin("https", "[2001:db8:1::18]"),
        Origin("https", f"{'a' * 64}.example.com"),
        Origin("https", ".".join(["x" * 63] * 4)),
        Origin("https", "-articles.example.com"),
        Origin("https", "articles_.example.com"),
        Origin("https", ARTICLE, 0),
        Origin("https", ARTICLE, 65536),
    ],
)
def test_origin_invalid_configuration(origin):
    with pytest.raises(ValueError):
        Script().client(origins=[origin])


@pytest.mark.parametrize(
    ("answer", "pinned"),
    [
        (["2001:0DB8:0001:0:0:0:0:0018", IPV4], IPV6),
        ([IPV4, IPV6], IPV4),
        (["2001:DB8:1::a"], "2001:db8:1::a"),
    ],
)
def test_address_accepts_a_complete_compliant_snapshot(answer, pinned):
    script = Script(answers=[iter(answer)], responses=[page()])
    client = script.client()
    result = client.preview(f"https://{ARTICLE}/brief")
    assert result.url == f"https://{ARTICLE}/brief"
    assert script.lookups == [ARTICLE]
    assert script.requests == [(result.url, pinned)]


@pytest.mark.parametrize(
    "answer",
    [
        [],
        ["198.51.100.4"],
        [IPV4, "198.51.100.4"],
        ["198.51.100.4", IPV4],
        [IPV6, "2001:db8:2::18"],
        [IPV4, "2001:db8:2::18"],
        [IPV4, "other.example.org"],
        [IPV4, "192.000.002.018"],
        [IPV4, "3221226002"],
        [IPV4, "2001:db8:1::18%test"],
        [IPV4, "::ffff:192.0.2.18"],
    ],
)
def test_address_denials_never_fetch(answer):
    script = Script(answers=[iter(answer)])
    with pytest.raises(PreviewRejected):
        script.client(networks=[*NETWORKS, "::ffff:192.0.2.0/120"]).preview(
            f"https://{ARTICLE}/"
        )
    assert script.lookups == [ARTICLE]
    assert script.requests == []


def test_address_oserror_is_unavailable():
    script = Script(answers=[OSError("resolver offline")])
    with pytest.raises(PreviewUnavailable):
        script.client().preview(f"https://{ARTICLE}/")
    assert script.lookups == [ARTICLE]
    assert script.requests == []


def test_redirect_relative_network_path_and_query_chain():
    start = f"https://{ARTICLE}/daily/one/page?old=1"
    second = f"https://{ARTICLE}/daily/item%2f2?x=2&x=1"
    third = f"https://{REDIRECTOR}:8443/archive?q=9"
    final = f"https://{REDIRECTOR}:8443/archive?edition=7"
    script = Script(
        answers=[[IPV4], ["192.0.2.19"], [IPV6], [IPV6]],
        responses=[
            redirect("../item%2f2?x=2&x=1#body", 301, "lOcAtIoN"),
            redirect("//GO.EXAMPLE.ORG.:08443/archive?q=9", 307),
            redirect("?edition=7#latest", 303),
            page("Final story"),
        ],
    )
    client = script.client(
        origins=[Origin("https", ARTICLE), Origin("https", REDIRECTOR, 8443)]
    )
    result = client.preview(start)
    assert (result.url, result.title) == (final, "Final story")
    assert script.lookups == [ARTICLE, ARTICLE, REDIRECTOR, REDIRECTOR]
    assert script.requests == [
        (start, IPV4), (second, "192.0.2.19"), (third, IPV6), (final, IPV6)
    ]


def test_redirect_upgrade_clears_query_and_can_reuse_client():
    start = f"http://{ARTICLE}/start"
    secure = f"https://{ARTICLE}/start?old=1"
    root_relative = f"https://{ARTICLE}/other/path?old=2"
    final = f"https://{ARTICLE}/other/path"
    script = Script(
        answers=[[IPV4]] * 5,
        responses=[
            redirect(secure, 308),
            redirect("/other/path?old=2", 302),
            redirect("?", 307),
            page("Upgraded"),
            page("Next request", status=201, headers={"Location": "/ignored"}),
        ],
    )
    client = script.client(
        origins=[Origin("http", ARTICLE), Origin("https", ARTICLE)], max_redirects=3
    )
    assert client.preview(start).url == final
    assert client.preview(start).title == "Next request"
    assert script.requests == [(url, IPV4) for url in [start, secure, root_relative, final, start]]


@pytest.mark.parametrize(
    "location",
    [
        None,
        "",
        "https://other.example.net/",
        "https://articles.example.com@other.example.org/",
        "https://@articles.example.com/",
        "https://articles%2eexample.com/",
        "https://articles.example.com:444/",
        "http://articles.example.com/next",
        "HTTPS:next",
        "https:///next",
        "///next",
        "  /next",
        "/ne\nxt",
        "/next\\item",
    ],
)
def test_redirect_denial_stops_before_second_lookup(location):
    start = f"https://{ARTICLE}/start"
    response = redirect(location) if location is not None else Response(302, {}, b"")
    script = Script(responses=[response])
    with pytest.raises(PreviewRejected):
        script.client(origins=[Origin("https", ARTICLE), Origin("http", ARTICLE)]).preview(start)
    assert script.lookups == [ARTICLE]
    assert script.requests == [(start, IPV4)]


def test_redirect_same_host_resolves_again_and_blocks_mixed_answer():
    start = f"https://{ARTICLE}/start"
    script = Script(
        answers=[[IPV4], [IPV4, "198.51.100.4"]],
        responses=[redirect("/next")],
    )
    with pytest.raises(PreviewRejected):
        script.client().preview(start)
    assert script.lookups == [ARTICLE, ARTICLE]
    assert script.requests == [(start, IPV4)]


@pytest.mark.parametrize("return_to_start", ["#latest", "HTTPS://ARTICLES.EXAMPLE.COM.:443/next"])
def test_redirect_repeat_is_rejected_before_another_lookup(return_to_start):
    start = f"https://{ARTICLE}/start"
    second = f"https://{ARTICLE}/next"
    script = Script(
        answers=[[IPV4], [IPV4]],
        responses=[redirect("/next"), redirect(return_to_start)],
    )
    with pytest.raises(PreviewRejected):
        script.client().preview(start)
    assert script.lookups == [ARTICLE, ARTICLE]
    assert script.requests == [(start, IPV4), (second, IPV4)]


@pytest.mark.parametrize("limit", [0, 1])
def test_redirect_budget_rejects_before_extra_lookup(limit):
    start = f"https://{ARTICLE}/start"
    second = f"https://{ARTICLE}/next"
    script = Script(
        answers=[[IPV4], [IPV4]],
        responses=[redirect("/next"), redirect("/last")],
    )
    with pytest.raises(PreviewRejected):
        script.client(max_redirects=limit).preview(start)
    assert script.lookups == [ARTICLE] * (limit + 1)
    assert script.requests == [(url, IPV4) for url in [start, second][:limit + 1]]


def test_redirect_zero_budget_allows_a_terminal_response():
    script = Script(responses=[page()])
    result = script.client(max_redirects=0).preview(f"https://{ARTICLE}/")
    assert result.title == "Latest edition"


def test_redirect_non_redirect_status_is_handled_as_final_response():
    script = Script(responses=[redirect("/ignored", status=304)])
    with pytest.raises(PreviewUnavailable):
        script.client().preview(f"https://{ARTICLE}/")
    assert script.lookups == [ARTICLE]
    assert script.requests == [(f"https://{ARTICLE}/", IPV4)]


def test_redirect_preserves_empty_segments_and_encoded_dots():
    start = f"https://{ARTICLE}/daily/first?old=1"
    final = f"https://{ARTICLE}/daily/part//%2E/item"
    script = Script(
        answers=[[IPV4], [IPV4]],
        responses=[redirect("./part//%2E/other/../item"), page()],
    )
    assert script.client().preview(start).url == final
    assert script.requests == [(start, IPV4), (final, IPV4)]

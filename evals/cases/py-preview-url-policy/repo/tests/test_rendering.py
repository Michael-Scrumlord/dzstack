"""Card rendering through the worker's fetch response."""

import pytest

from linkpreview import PreviewUnavailable, Response


URL = "https://articles.example.com/dispatch"


def test_reads_html_using_response_charset(adapters):
    html = """
    <!doctype html>
    <title>Café &amp; city news</title>
    <meta NAME="description" content=" A short&#10; update. ">
    """
    adapters.response = Response(
        200, {"cOnTeNt-tYpE": 'Text/HTML; charset="iso-8859-1"'}, html.encode("latin1")
    )
    card = adapters.client().preview(URL)
    assert card.title == "Café & city news"
    assert card.description == "A short update."


def test_first_nonempty_values_win(adapters):
    html = b"""
    <title>    </title>
    <title>Morning
    Dispatch</title><title>Later title</title>
    <meta name="description" content="">
    <meta name="description" content=" Weather &amp; traffic ">
    <meta name="description" content="Later description">
    """
    adapters.response = Response(200, {"Content-Type": "text/html"}, html)
    card = adapters.client().preview(URL)
    assert card.title == "Morning Dispatch"
    assert card.description == "Weather & traffic"


def test_unknown_charset_falls_back_to_utf8_with_replacement(adapters):
    adapters.response = Response(
        200, {"Content-Type": "text/html; charset=future"}, b"<title>Section \xff</title>"
    )
    assert adapters.client().preview(URL).title == "Section \ufffd"


def test_missing_metadata_is_empty(adapters):
    adapters.response = Response(200, {"Content-Type": "text/html"}, b"<p>Short note</p>")
    card = adapters.client().preview(URL)
    assert (card.title, card.description) == ("", "")


@pytest.mark.parametrize("headers", [{}, {"Content-Type": "application/octet-stream"}])
def test_invalid_content_type_is_unavailable(adapters, headers):
    adapters.response = Response(200, headers, b"<title>Ignored</title>")
    with pytest.raises(PreviewUnavailable):
        adapters.client().preview(URL)


def test_exact_body_limit_is_allowed(adapters):
    body = b" " * (256 * 1024)
    adapters.response = Response(200, {"Content-Type": "text/html"}, body)
    assert adapters.client().preview(URL).title == ""


def test_body_over_limit_is_unavailable(adapters):
    body = b" " * (256 * 1024 + 1)
    adapters.response = Response(200, {"Content-Type": "text/html"}, body)
    with pytest.raises(PreviewUnavailable):
        adapters.client().preview(URL)

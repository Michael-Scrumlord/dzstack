"""Extract the dashboard card's small HTML metadata subset."""

from email.message import Message
from html.parser import HTMLParser

from .models import Preview, PreviewUnavailable, Response


MAX_BODY_BYTES = 256 * 1024


class _CardParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = ""
        self.description = ""
        self._title_pieces: list[str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "title" and not self.title and self._title_pieces is None:
            self._title_pieces = []
        if tag == "meta" and not self.description:
            attributes = dict(attrs)
            name = attributes.get("name") or ""
            if name.strip().lower() == "description":
                self.description = _compact(attributes.get("content") or "")

    def handle_endtag(self, tag: str) -> None:
        if tag == "title" and self._title_pieces is not None:
            self.title = _compact("".join(self._title_pieces))
            self._title_pieces = None

    def handle_data(self, data: str) -> None:
        if self._title_pieces is not None:
            self._title_pieces.append(data)

    def close(self) -> None:
        super().close()
        # A truncated document can still supply the title text it sent.
        self.handle_endtag("title")


def _compact(text: str) -> str:
    return " ".join(text.split())


def _decode(body: bytes, charset: str | None) -> str:
    if charset:
        try:
            return body.decode(charset, errors="replace")
        except LookupError:
            pass
    return body.decode("utf-8", errors="replace")


def render_card(url: str, response: Response) -> Preview:
    if not 200 <= response.status < 300:
        raise PreviewUnavailable(f"HTTP status {response.status}")
    if len(response.body) > MAX_BODY_BYTES:
        raise PreviewUnavailable("Response exceeded the preview body limit")

    content_type = response.header("Content-Type")
    if not content_type:
        raise PreviewUnavailable("Response lacks a content type")
    headers = Message()
    headers["Content-Type"] = content_type
    if headers.get_content_type() != "text/html":
        raise PreviewUnavailable("Response is not HTML")

    parser = _CardParser()
    parser.feed(_decode(response.body, headers.get_content_charset()))
    parser.close()
    return Preview(url=url, title=parser.title, description=parser.description)

"""Validate the resolver snapshot and choose the address for a request."""

from collections.abc import Iterable
from ipaddress import IPv4Address, IPv4Network, IPv6Network, ip_address, ip_network

from .models import PreviewRejected, PreviewUnavailable, Resolver


def _network(value: str) -> IPv4Network | IPv6Network:
    if not isinstance(value, str) or "/" not in value:
        raise ValueError("Expected a CIDR string")
    return ip_network(value)


class AddressPolicy:
    def __init__(self, networks: Iterable[str]):
        self._networks = tuple(map(_network, networks))

    def resolve(self, host: str, resolver: Resolver) -> str:
        try:
            # Materialize the answers before choosing a route. Some adapters
            # produce records lazily and can fail partway through iteration.
            answers = tuple(resolver(host))
        except OSError as exc:
            raise PreviewUnavailable("DNS resolution failed") from exc

        if not answers:
            raise PreviewRejected("DNS answer was empty")
        addresses = tuple(self._approved_address(answer) for answer in answers)
        return str(addresses[0])

    def _approved_address(self, answer: str) -> IPv4Address:
        if not isinstance(answer, str) or "%" in answer:
            raise PreviewRejected("Invalid address in DNS answer")
        try:
            address = ip_address(answer)
        except ValueError as exc:
            raise PreviewRejected("Invalid address in DNS answer") from exc
        # Until the address handoff supports both families, refuse the whole
        # answer if any of its records are outside the supported subset.
        if not isinstance(address, IPv4Address):
            raise PreviewRejected("Only IPv4 is enabled")
        if not any(address in network for network in self._networks):
            raise PreviewRejected("Address is outside the approved networks")
        return address

# ADR-0064: Remote clients may turn on the Direct Live API and sample audio

- **Status:** Accepted
- **Date logged:** 2026-12-25

## Decision

A client on another device may turn on the Direct Live API or sample audio, by
request header or `POST /config`, if and only if Remote Control or a web tunnel
is on. This is intended, not a security gap.

- The server listens only on this computer until the user turns on Remote
  Control or runs a tunnel. Both are opt-in and carry warnings.
- The Direct Live API can do basically what Producer Pal's own tools already do,
  through a different interface. It gives a remote client no new power.
- Sample audio follows the same rule. It differs in one way: the contents of
  audio files reach the client. The remote access docs warn about that.

The chat UI still locks both checkboxes on another device, and browser pages
from other sites are still refused.

## Rejected

- **Honoring these settings only from Live's computer.** It broke the flags for
  bridges in WSL2, Docker, a VM or on another computer, and for local browser
  clients and proxies. Once Remote Control is on, it protects nothing real.

## Revisit if

Producer Pal gets authentication, or one of these settings gives a client power
over the computer that the tools don't.

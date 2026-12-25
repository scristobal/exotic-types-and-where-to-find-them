---
name: change-an-example
description: Add or change a code example of the guide, or update the compiler messages after a compiler changes. Use for edits to samples/ or to compiler versions in nix/tools.nix.
---

# Change an example

Each example is one file, `samples/<type>.<language>.txt`. It has a few fields at the top, then the `broken` program and the `fixed` one. `«` and `»` mark the part that is underlined on the page. The compiler doesn't get to see them.

1. Edit the file, or copy a similar one. `tool` is a name from `nix/tools.nix`.
2. Run `nix build .#checks.x86_64-linux.<type>-<language> -L` from the project root. It fails if the compiler accepts the broken program or rejects the fixed one.
3. Run `nix/sync.sh v6`. It writes all examples, with what their compilers say, to `v6/samples.js`. Look at the difference: only the messages you meant to change should be in it.
4. Open the example on the page. For a new one, also add it to "Where to find them" in its section and to the range map, both in `v6/index.html`.

Never edit a message by hand. If a compiler's words aren't clear, choose another example.

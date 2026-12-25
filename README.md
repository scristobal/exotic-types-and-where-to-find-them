# Exotic types and where to find them

A guide to refinement types, pattern types, linear types and eleven relatives. For each type it
shows what it is, code that a compiler rejects and accepts, and real projects that use it.

**Read it at <https://scristobal.github.io/exotic-types-and-where-to-find-them/>**, or open
`v6/index.html` in a browser. It's plain HTML, CSS and JavaScript, without a build step.

## What's in here

| | |
|---|---|
| `v6/` | the guide. Only this folder is published |
| `samples/` | its 59 examples, each with a broken and a fixed version |
| `nix/tools.nix` | the 24 compilers that check them |
| `v1/` to `v5/`, `index.html` | the earlier versions, and a page that lists them |
| `story/`, the rest of `nix/` | what only the earlier versions need |

[AGENTS.md](AGENTS.md) has the working agreements for coding agents, with guides to
[change an example](.agents/skills/change-an-example/SKILL.md) and to
[publish](.agents/skills/publish/SKILL.md).

## Check the examples

You need x86-64 Linux and [Nix](https://nixos.org) with flakes enabled. Every broken version must
be rejected and every fixed one accepted, in a sandbox without network access:

```
nix build .#samples                               # all of them
nix build .#checks.x86_64-linux.linear-haskell    # one example
```

`nix develop` gives you a shell with every compiler as `exotic-<name>`, which checks a file, and
`exotic-go-<name>`, which runs it.

## Licence

Public domain, with [CC0 1.0](LICENSE). Use it for anything, without asking. Two things in here
are other people's work and keep their own licences:

- The typefaces are under the SIL Open Font License or the Apache License 2.0. The texts are in the
  `fonts/` folder of each version.
- `nix/emulator/*.patch` change QEMU, so they're under the GNU General Public License, version 2.

## The earlier versions

`index.html` lists them and opens straight from disk. Everything works that way except compiling.
`nix flake check` tests all of the following, together with the examples:

- **The night shift** in v5 (`story/`): the plain program must compile and run with all six
  bugs in it. The typed one must reject five of them when they're put back, and must
  accept the sixth.
- **The machines in v5** (`nix/browser/`, `nix/emulator/`): every example must give
  the same verdict there too. The 64-bit ones are checked in normal QEMU, before their
  state is saved. That the browser gives the same answers was tested by hand, in Chrome.

### Compile the examples in v5

Serve the versions to your own computer, and open <http://localhost:8080/v5/>:

```
nix run
```

The first run builds the machines described below. It downloads 24 compilers, builds some of
them and an emulator from source, and takes a long time. Idris 2 alone took 7 minutes on
16 cores.

There, click the code of an example, change it and press Compile. The compiler runs
inside the page, on a small Linux computer in WebAssembly. No server is involved, and
what you type stays in the browser.

All 24 compilers and all 59 examples work there. There are two kinds of computer:

- **32-bit**, emulated by [v86](https://github.com/copy/v86), for Rust (stable, nightly
  and Par), GHC, OCaml, TypeScript (plain and with Effect) and Idris 2. It's the quicker
  one. `nix/browser/` defines it.
- **64-bit**, emulated by [QEMU](https://www.qemu.org/), for the other 16 and for the one
  GHC example that needs more libraries. Most need a 64-bit machine. A few might also run
  on the 32-bit one, but weren't tried. `nix/emulator/` defines it.

A machine starts from a saved state, with its compiler already loaded, so it's ready a few
seconds after the download. In Chrome on a fast desktop, the 64-bit examples took between
2 seconds (OxCaml) and a minute (Scala). The first one is the slowest. The tab needs up to
2 GB of memory for one 64-bit machine, and about 3 GB if a 32-bit one is running too.

| | Download before the first answer |
|---|---|
| 32-bit | 6 to 71 MB |
| 64-bit | 17 MB (OxCaml) to 176 MB (Lean), plus the parts of its disk that the compiler reads |

#### On a web server

Build the site and copy the folder, which is about 4 GB:

```
nix build .#site
```

The 64-bit machine uses threads. Browsers only allow those if the server sends these two
headers with every file, as `nix/serve.py` does:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

The page also has to come over HTTPS, or from `localhost`. Without all that, the eight
compilers on the 32-bit machine still work and the other examples are read only.

#### Where the 64-bit emulator comes from

QEMU itself can only run as WebAssembly with a slow interpreter. `wasm-tcg.patch` is
[Kohei Tokunaga's work](https://github.com/ktock/qemu-wasm), which translates the emulated
program to WebAssembly while it runs. It has been
[proposed to QEMU](https://patchew.org/QEMU/cover.1769407033.git.ktokunaga.mail@gmail.com)
but isn't part of it yet. `wasm-tcg-faster.patch` was written for this site and makes that
several times faster. It has only been tested with these compilers. QEMU is under the
GPL, version 2.

#### Outside the browser

There is also a bigger virtual machine outside the browser, with all 24 compilers. It
needs KVM. v3 and v4 use it too:

```
nix run .#vm
```

<!-- methodology source="scristobal/north-star" reviewed="r2" name="True North" -->

# Exotic types and where to find them

A guide to fourteen unusual types: what each one is, code that a compiler rejects and accepts, and real projects that use it. It's published at <https://scristobal.github.io/exotic-types-and-where-to-find-them/>.

## Primary directives

1. **Protect the [North Star](#approved-north-star-guidelines).** On conflict, name the guideline or non-goal, explain the trade-off and offer a compatible approach. Pause only the conflicting work. A conflicting request alone leaves the decision in force. Keep proposals separate. Only the owner can approve additions, changes or removals. Record approved wording here before implementation.
2. **Keep the project self-contained.** The guide must open from a fresh checkout in any browser, without a build, a server or the network.
3. **Preserve the originals.** Work from the [sources](#development). Protect unrelated edits. The earlier versions, `v1` to `v5`, stay as they are. Commit, push or publish only when requested.
4. **Use focused skills.** Read the relevant [project skill](#project-skills) before changing its area. Extend it first. Add a skill only for distinct, recurring work. Keep its tools alongside it. Repair stale steps within scope and rerun them.
5. **Minimize the instructions required to produce the intended outcome.** Every instruction, skill, tool and permanent test must justify its continued existence. When revising a workflow, remove duplication and retire obsolete steps after checking who uses them.

These directives take precedence over other project guidance. Keep procedures in [Development](#development) or the relevant skill.

## Approved North Star guidelines

1. **The types and their code are the page.** Anything else has to help explain a type. This rules out toys, stories and search.
2. **Pictures explain themselves.** They need no interaction. This rules out animated or clickable diagrams.
3. **Every message is real.** Examples show what a compiler actually said, and "Out in the wild" links to real code. This rules out shortened or invented errors.
4. **Each type has its own look.** Colour and lettering are chosen by eye, not by a system. This rules out colour-coding by category.
5. **It opens anywhere.** No build step, no server, nothing loaded from other sites. This rules out frameworks and analytics scripts.

### Non-goals

- Editing or compiling code on the page.
- Explaining how the page was made.
- Any link to language-expedition, for now.

## Development

- The guide is `v6/`. Open `v6/index.html` in a browser. Nothing has to be installed.
- Edit `v6/index.html`, `v6/styles.css` and `v6/app.js` directly. The pictures are drawn in `index.html`, in the block of `<symbol>`s at the top.
- `v6/samples.js` is generated, so edit the examples in `samples/` instead. That needs x86-64 Linux with Nix and its flakes enabled.
- `nix/browser/`, `nix/emulator/`, `nix/run/`, `nix/vm.nix`, `nix/keeper.py` and `story/` only serve the earlier versions. The [README](README.md#the-earlier-versions) explains them.

## After every iteration

- Keep reviews read-only unless edits were requested. Choose the smallest check that can expose the likely failure.
- After a change to the page, run `nix run .#look -- v6 <folder>`. It saves screenshots in light, dark and phone size, and reports accessibility problems, sideways scrolling and dead links. Look at the pictures, because it can't judge them.
- Claims about compilers and links to source code go out of date. Check them where they come from before repeating them.
- Show or link the result. State what you checked, what failed and what remains unverified.

## Project skills

- [Change an example](.agents/skills/change-an-example/SKILL.md) for code samples and the compiler messages next to them.
- [Publish](.agents/skills/publish/SKILL.md) to put the guide on GitHub Pages.

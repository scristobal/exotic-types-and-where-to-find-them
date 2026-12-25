---
name: publish
description: Publish the guide to GitHub Pages, or find out why the published page differs from the repository. Use only when the owner asks to publish.
---

# Publish the guide

GitHub Pages serves the branch `gh-pages`, which has the contents of `v6/` and nothing else. That keeps the earlier versions and the project's own files off the website. Never commit to that branch by hand.

1. Commit the changes on `main` and push them. Only what is committed gets published.
2. From the project root, run:

   ```
   git push origin "$(git subtree split --prefix=v6)":refs/heads/gh-pages
   ```

3. After a minute or two, open <https://scristobal.github.io/exotic-types-and-where-to-find-them/> and look at the change. Browsers may keep the old files for ten minutes.
4. Check that <https://scristobal.github.io/exotic-types-and-where-to-find-them/v1/> is still missing.

If there is no page at all, choose the branch `gh-pages` and the folder `/ (root)` in the repository's settings, under Pages. If the address changes, change it in the `<head>` of `v6/index.html` too. `v6/preview.png` is the picture that appears when somebody shares the link.

# Reads samples/*.txt and compiles both halves of each one in the Nix sandbox:
# no network, no home directory, nothing on PATH but the pinned compiler.
{ pkgs, tools, dir }:
let
  inherit (pkgs) lib;
  plain = lib.replaceStrings [ "«" "»" ] [ "" "" ];

  parse = file:
    let
      parts = lib.splitString "\n--- " (lib.fileContents (dir + "/${file}"));
      header = lib.listToAttrs (map
        (l: let m = lib.splitString ": " l; in lib.nameValuePair (lib.head m) (lib.concatStringsSep ": " (lib.tail m)))
        (lib.splitString "\n" (lib.head parts)));
      body = lib.listToAttrs (map
        (p: let ls = lib.splitString "\n" p; in lib.nameValuePair (lib.head ls) (lib.concatStringsSep "\n" (lib.tail ls)))
        (lib.tail parts));
    in
    header // body // { id = lib.removeSuffix ".txt" file; };

  all = map parse (lib.filter (lib.hasSuffix ".txt") (lib.attrNames (builtins.readDir dir)));

  check = s:
    let t = tools.${s.tool} or (throw "${s.id}: there is no tool called ${s.tool}"); in
    pkgs.runCommand "sample-${s.id}"
      {
        inherit (s) broken fixed file;
        brokenSource = plain s.broken + "\n";
        fixedSource = plain s.fixed + "\n";
        passAsFile = [ "brokenSource" "fixedSource" ];
        nativeBuildInputs = [ t.run ];
      } ''
      export HOME=$TMPDIR/home
      mkdir -p $HOME $out broken fixed
      cp $brokenSourcePath broken/$file
      cp $fixedSourcePath fixed/$file
      (cd broken && exotic-${t.id} $file > $out/broken.log 2>&1) && brokenOk=1 || brokenOk=0
      (cd fixed && exotic-${t.id} $file > $out/fixed.log 2>&1) && fixedOk=1 || fixedOk=0
      if [ $brokenOk = 1 ]; then echo "${s.id}: the broken version compiled"; cat $out/broken.log; exit 1; fi
      if [ $fixedOk = 0 ]; then echo "${s.id}: the fixed version was rejected"; cat $out/fixed.log; exit 1; fi
    '';

  checks = lib.listToAttrs (map (s: lib.nameValuePair (lib.replaceStrings [ "." ] [ "-" ] s.id) (check s)) all);
in
{
  inherit checks;
  json = pkgs.runCommand "samples.json"
    {
      nativeBuildInputs = [ pkgs.jq ];
      entries = builtins.toJSON (map
        (s: { inherit (s) id lang file broken fixed; tool = s.tool; label = tools.${s.tool}.label; version = tools.${s.tool}.version; log = "${check s}/broken.log"; })
        all);
      passAsFile = [ "entries" ];
    } ''
    mkdir logs
    jq -r '.[] | "\(.id)\t\(.log)"' $entriesPath | while IFS=$'\t' read -r id log; do
      jq -Rs --arg id "$id" '{id: $id, says: .}' "$log" > "logs/$id.json"
    done
    jq -s '(.[0]) as $m | (.[1:] | map({(.id): .says}) | add) as $says | $m | map(del(.log) + {says: $says[.id]})' $entriesPath logs/*.json > $out
  '';
}

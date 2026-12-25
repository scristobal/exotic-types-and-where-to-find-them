{
  description = "Exotic types and where to find them: the samples, their compilers and a VM to run them in";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    rust-overlay.url = "github:oxalica/rust-overlay";
    rust-overlay.inputs.nixpkgs.follows = "nixpkgs";
  };

  outputs = { self, nixpkgs, rust-overlay }:
    let
      system = "x86_64-linux";
      pkgs = import nixpkgs { inherit system; overlays = [ rust-overlay.overlays.default ]; };
      inherit (pkgs) lib;

      tools = import ./nix/tools.nix { inherit pkgs; };
      samples = import ./nix/samples.nix { inherit pkgs tools; dir = ./samples; };
      gate = import ./nix/samples.nix { inherit pkgs tools; dir = ./story; };
      story = import ./nix/story.nix {
        inherit pkgs tools;
        rust = pkgs.rust-bin.stable.${tools.rustc.version}.minimal;
        linear = gate.json;
        dir = ./story;
      };
      toolbox = pkgs.symlinkJoin { name = "exotic-toolbox"; paths = lib.concatMap (t: [ t.run t.go ]) (lib.attrValues tools); };

      # The machine that runs inside the page.
      inPage = import ./nix/browser {
        inherit pkgs tools;
        pkgs32 = import nixpkgs { system = "i686-linux"; overlays = [ rust-overlay.overlays.default ]; };
        samples = samples.json;
      };
      # The compilers that have no 32-bit version run in a 64-bit one.
      inPage64 = import ./nix/emulator/machines.nix {
        inherit pkgs tools;
        inherit (inPage) covered;
        samples = samples.json;
      };
      # The whole site with those machines, for any web server.
      fullSite = pkgs.runCommand "exotic-types-site" { } ''
        mkdir $out
        cp -r ${site}/* $out
        mkdir $out/machine
        ln -s ${machines}/* $out/machine
      '';
      machines = pkgs.runCommand "exotic-machines" { } ''
        mkdir $out
        ln -s ${inPage.machine}/* $out
        ln -s ${inPage64.page} $out/pc
        rm $out/index.json
        ${pkgs.jq}/bin/jq -s '.[0] * .[1]' ${inPage.machine}/index.json ${inPage64.page}/index.json > $out/index.json
      '';
      serve = name: folder: address: pkgs.writeShellApplication {
        inherit name;
        runtimeInputs = [ pkgs.python3 ];
        text = ''
          port=''${1:-8080}
          echo "${address}   (Ctrl + C to stop)"
          exec python3 ${./nix/serve.py} ${folder} "$port"
        '';
      };

      browser = pkgs.playwright-driver.selectBrowsers { withFirefox = false; withWebkit = false; withFfmpeg = false; };
      axe = pkgs.fetchzip {
        url = "https://registry.npmjs.org/axe-core/-/axe-core-4.14.1.tgz";
        hash = "sha256-1EuWLvPcoLK4JSz9cJ1RUQ2J/GTeYGsfa5qKrz7msFk=";
        stripRoot = false;
      };

      # Only the finished versions of the site, so that editing anything else
      # doesn't rebuild the machine.
      site = lib.fileset.toSource {
        root = ./.;
        fileset = lib.fileset.unions (map (v: lib.fileset.maybeMissing (./. + "/${v}")) [ "index.html" "README.md" "thumbs" "v1" "v2" "v3" "v4" "v5" "v6" ]);
      };
      machine = nixpkgs.lib.nixosSystem {
        specialArgs = { inherit tools toolbox site; hostPort = 8080; };
        modules = [ ./nix/vm.nix { nixpkgs.pkgs = pkgs; } ];
      };
    in
    {
      # One check per sample: `nix build .#checks.x86_64-linux.linear-haskell`
      checks.${system} = lib.mapAttrs' (id: lib.nameValuePair "browser-${id}") inPage.machines // lib.mapAttrs' (id: lib.nameValuePair "browser64-${id}") inPage64.states // samples.checks // story.checks // {
        story-gate = gate.checks.linear;
      };

      packages.${system} = {
        # Every sample with what its compiler said, as one JSON file.
        samples = samples.json;
        # The night shift from v5: both programs, their output and the messages.
        story = story.json;
        # All the compilers, each behind an `exotic-<tool>` command.
        inherit toolbox;
        # Screenshots and accessibility checks: `nix run .#look -- v2 out/`
        look = pkgs.writeShellApplication {
          name = "look";
          runtimeInputs = [ pkgs.nodejs ];
          text = ''
            export PLAYWRIGHT_BROWSERS_PATH=${browser}
            export PLAYWRIGHT=${pkgs.playwright-driver}/index.js
            export AXE=${axe}/package/axe.min.js
            exec node ${./nix/look.mjs} "$@"
          '';
        };
        # `nix run`, then open http://localhost:8080. Nothing runs on the server:
        # the page brings its own machine.
        default = serve "exotic-types" fullSite "Exotic types: http://localhost:$port/v6/";
        # The same thing as a folder, to put on a web server.
        site = fullSite;
        # `nix run .#vm`: a bigger machine, outside the page, with all the compilers.
        vm = pkgs.writeShellApplication {
          name = "exotic-vm";
          runtimeInputs = [ pkgs.coreutils ];
          # QEMU's sockets go into one folder that is always removed afterwards.
          text = ''
            TMPDIR=$(mktemp -d)
            export TMPDIR
            trap 'rm -rf "$TMPDIR"' EXIT
            echo "Starting. The site will be at http://localhost:8080 in about ten seconds."
            ${machine.config.system.build.vm}/bin/run-exotic-vm "$@"
          '';
        };
      };

      devShells.${system}.default = pkgs.mkShellNoCC {
        packages = [ toolbox ];
      };
    };
}

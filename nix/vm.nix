# A throwaway NixOS machine that serves the site and compiles code for it.
#  - it reads compilers from the host's /nix/store, so there is no big image
#  - its root file system is in memory, so nothing survives a shutdown
#  - it cannot reach the network; only one port is open, and only to this host
{ pkgs, lib, modulesPath, config, toolbox, tools, site, hostPort, ... }:
let
  toolsJson = pkgs.writeText "tools.json" (builtins.toJSON (lib.mapAttrs (_: t: { inherit (t) label version; }) tools));
in
{
  imports = [ "${modulesPath}/virtualisation/qemu-vm.nix" "${modulesPath}/profiles/minimal.nix" ];

  virtualisation = {
    cores = 4;
    memorySize = 6144;
    diskImage = null;
    graphics = false;
    restrictNetwork = true;
    forwardPorts = [{ from = "host"; host.address = "127.0.0.1"; host.port = hostPort; guest.port = 80; }];
  };

  networking.hostName = "exotic";
  networking.firewall.allowedTCPPorts = [ 80 ];
  boot.loader.timeout = 0;
  boot.kernelParams = [ "quiet" ];
  documentation.enable = false;
  system.stateVersion = lib.trivial.release;

  users.users.visitor = { isNormalUser = true; };
  services.getty = {
    autologinUser = "visitor";
    helpLine = lib.mkForce ''

      The site is at http://localhost:${toString hostPort}
      Samples are in /etc/samples and each compiler is an exotic-<tool> command.
      Press Ctrl-A, then X, to switch the machine off.
    '';
  };
  environment.systemPackages = [ toolbox ];
  environment.etc.samples.source = ../samples;

  systemd.services.keeper = {
    description = "Site and compilers";
    wantedBy = [ "multi-user.target" ];
    after = [ "network.target" ];
    serviceConfig = {
      ExecStart = "${pkgs.python3Minimal}/bin/python3 ${./keeper.py} ${site} ${toolsJson} ${toolbox} 80";
      DynamicUser = true;
      AmbientCapabilities = "CAP_NET_BIND_SERVICE";
      CapabilityBoundingSet = "CAP_NET_BIND_SERVICE";
      PrivateTmp = true;
      ProtectSystem = "strict";
      ProtectHome = true;
      NoNewPrivileges = true;
      MemoryMax = "5G";
      TasksMax = 512;
      Restart = "always";
    };
  };
}

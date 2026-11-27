# Parameterized Software Deployment Manager profile
# Applies ad-hoc software deployments from software_manager::state without
# creating duplicate declarations against existing role modules.
class software_manager {
  include software_manager::state

  $hostname = $facts['networking']['hostname']
  $node_pkgs = $software_manager::state::node_packages[$hostname]

  if $node_pkgs =~ Hash {
    $node_pkgs.each |String $pkg, String $ensure_state| {
      if !defined(Package[$pkg]) {
        package { $pkg:
          ensure  => $ensure_state,
          require => Exec['apt_update'],
        }
      }
    }
  }
}

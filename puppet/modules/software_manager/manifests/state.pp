# Managed by DevOps Command Center Software Deployment Manager.
# Maps short node hostname -> { package_name => ensure_state }.
class software_manager::state {
  $node_packages = {
    'node-01' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-02' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-03' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-04' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-05' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-06' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-07' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-08' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-09' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
    'node-10' => {
      'htop' => 'installed',
      'nginx' => 'installed',
    },
  }
}

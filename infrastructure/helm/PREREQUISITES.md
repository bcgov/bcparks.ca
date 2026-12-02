# Prerequisites

Install the tools. The commands are for macOS with Homebrew; see each tool's site for other platforms, including the [helm-secrets installation guide](https://github.com/jkroepke/helm-secrets/wiki/Installation).

```sh
# Helm 4 or later (https://helm.sh/docs/intro/install/). If Helm 3 is installed, use brew upgrade helm.
brew install helm
helm version --short # should print v4.x

# OpenShift CLI
brew install openshift-cli

# GnuPG, to convert the helm-secrets author's public key for signature verification
brew install gnupg
curl -sL https://github.com/jkroepke.gpg | gpg --dearmor > /tmp/helm-secrets.gpg

# helm-secrets plugin (Helm 4 needs all three packages)
helm plugin install oci://ghcr.io/jkroepke/helm-secrets/secrets:4.7.9 --keyring /tmp/helm-secrets.gpg
helm plugin install oci://ghcr.io/jkroepke/helm-secrets/secrets-getter:4.7.9 --keyring /tmp/helm-secrets.gpg
helm plugin install oci://ghcr.io/jkroepke/helm-secrets/secrets-post-renderer:4.7.9 --keyring /tmp/helm-secrets.gpg

# vals resolves the ref+vault:// references (0.22.0 or later)
brew install vals

# Vault CLI
brew tap hashicorp/tap
brew install hashicorp/tap/vault
```

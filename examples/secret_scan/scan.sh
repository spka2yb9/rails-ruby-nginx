#!/usr/bin/env bash
#region scan
docker run --rm -v "$PWD:/repo:ro" \
  ghcr.io/betterleaks/betterleaks:v2.0.3 git /repo \
  --redact --include=merges
#endregion

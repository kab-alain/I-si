#!/usr/bin/env bash
set -euo pipefail
# An authorized local administrator enters the new password at the psql prompt.
exec psql -X -h localhost -U postgres -d postgres -c '\password postgres'

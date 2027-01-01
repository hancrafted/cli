#!/bin/sh
if [ -d .hancrafted/runs ]; then
  /bin/mkdir -p before-the-end/.hancrafted
  /bin/cp -R .hancrafted/runs before-the-end/.hancrafted/runs
  /bin/rm -r .hancrafted/runs
  echo taken > .hancrafted/runs
fi
. "$STAND_IN"

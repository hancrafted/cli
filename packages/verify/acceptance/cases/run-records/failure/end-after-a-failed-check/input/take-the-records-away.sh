if [ -d .hancrafted/runs ]; then
  mkdir -p before-the-end/.hancrafted
  cp -R .hancrafted/runs before-the-end/.hancrafted/runs
  rm -r .hancrafted/runs
  echo taken > .hancrafted/runs
fi
exit 1

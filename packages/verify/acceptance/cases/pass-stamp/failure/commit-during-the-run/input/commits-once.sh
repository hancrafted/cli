# Applies the step then/during once, in the checkout and not in the worktree of a hook.
steps=.git/then/during
if [ -d $steps ]; then
  cp -R $steps/. .
  rm -r $steps
  git commit --quiet --all --message broken
fi

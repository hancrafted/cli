// Markdown's suites address fixtures and `package.json` relative to their package root.
process.chdir(process.env.PACKAGE_ROOT ?? process.cwd());

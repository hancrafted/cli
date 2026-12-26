process.chdir(process.env.PACKAGE_ROOT ?? process.cwd());

const absentSettingsFolder = `${process.cwd()}/node_modules/.absent-user-settings`;
process.env.XDG_CONFIG_HOME = absentSettingsFolder;
process.env.APPDATA = absentSettingsFolder;

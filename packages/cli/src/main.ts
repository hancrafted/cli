import { dispatch } from './dispatch.ts';

const termination = await dispatch(process.argv.slice(2));
if (termination.stdout !== '') process.stdout.write(termination.stdout);
if (termination.stderr !== '') process.stderr.write(termination.stderr);
process.exitCode = termination.code;

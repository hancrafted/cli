import { readFileSync } from 'node:fs';

const HOST_REMINDERS = /<system-reminder>[\s\S]*?<\/system-reminder>/g;
const { prompt } = JSON.parse(readFileSync(0, 'utf8')) as { prompt: string };

if (/^merged[.!]?$/i.test(prompt.replace(HOST_REMINDERS, '').trim())) {
  console.log(
    'The user\'s whole message is "merged": the pull request of this conversation has merged. Invoke the `cleanup` skill for it now.',
  );
}

import { owner, json } from '../lib/auth.js';
import { weather } from '../lib/weather.js';

export const GET = owner(async request => json(await weather(request.headers)));

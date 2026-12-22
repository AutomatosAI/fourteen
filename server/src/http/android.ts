// Whether a request came from the Android app. The app names no platform; what tells is the HTTP
// client under it: on Android every call goes through OkHttp, which sends `okhttp/<version>` as the
// User-Agent when the app sets none (src/api/transport.ts, expo/fetch), and an iPhone's says CFNetwork.
//
// It is used to keep Health Connect data from the coaches (docs/api.md, "A coach and your week"), and
// only ever to refuse or to leave something out, never to allow anything: a caller who writes another
// User-Agent gains nothing but to send their own figures, which no app of ours does.

import type { Request } from 'express';

const OKHTTP = /^okhttp\//i;

export const fromAndroid = (req: Pick<Request, 'get'>): boolean => OKHTTP.test(req.get('user-agent') ?? '');

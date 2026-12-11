#!/usr/bin/env python3
"""Prove BreakIn accounts are private: run after any change to schema.sql, and before every publish
that touches accounts. Prints `ok` only if every check passes; otherwise lists what failed and exits 1.

Needs private/accounts-test.json (never committed):
  {"url": "https://<project>.supabase.co", "anon_key": "<public key>",
   "a": {"email": "...", "password": "..."}, "b": {"email": "...", "password": "..."}}
Users a and b are test accounts made in the Supabase dashboard (Authentication -> Add user, with a
password). Students never get passwords; the test accounts have them only so this script can sign in.

Standard library only. It leaves no rows behind: everything it adds, it deletes at the end.
"""
import json, sys, uuid, urllib.request, urllib.error, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / 'private' / 'accounts-test.json').read_text())
URL, KEY = CFG['url'].rstrip('/'), CFG['anon_key']
fails = []


def call(method, path, token=None, body=None, prefer='return=representation'):
    """One HTTP call to Supabase. Returns (status, parsed body or text)."""
    headers = {'apikey': KEY, 'Content-Type': 'application/json', 'Prefer': prefer}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(URL + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read().decode() or 'null'
            return r.status, json.loads(raw)
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, raw


def check(name, ok, detail=''):
    print(('  ok    ' if ok else '  FAIL  ') + name + ('' if ok else f'  ({detail})'))
    if not ok:
        fails.append(name)


def sign_in(who):
    s, b = call('POST', '/auth/v1/token?grant_type=password', body=CFG[who])
    if s != 200:
        sys.exit(f'Could not sign in test user {who}: {s} {b}')
    return b['access_token'], b['user']['id']


def refused(status, body):
    """A write was blocked: an error status, or success with nothing changed."""
    return status >= 400 or body in ([], None)


ta, ida = sign_in('a')
tb, idb = sign_in('b')
print('Signed in test users a and b.')
cid = 'check-' + uuid.uuid4().hex[:12]
good = {'test': 'numerical', 'mode': 'standard', 'level': 'moderate', 'score': 75, 'score_text': '12 of 16',
        'report': {'check': True}, 'client_id': cid}

print('\nOwn data works')
s, b = call('POST', '/rest/v1/attempts', ta, good)
check('a can save an attempt', s == 201 and b and b[0]['user_id'] == ida, f'{s} {b}')
row = b[0]['id'] if s == 201 and b else None
s, b = call('GET', f'/rest/v1/attempts?id=eq.{row}', ta)
check('a can read it back, unchanged', s == 200 and len(b) == 1 and float(b[0]['score']) == 75, f'{s} {b}')
s, b = call('POST', '/rest/v1/attempts', ta, good)
check('the same save sent twice is refused (no duplicates)', s == 409, f'{s} {b}')
s, b = call('GET', '/rest/v1/profiles?select=id,first_name', ta)
check('a sees exactly one profile, their own', s == 200 and len(b) == 1 and b[0]['id'] == ida, f'{s} {b}')

print('\nOther students can\'t see or touch it')
s, b = call('GET', f'/rest/v1/attempts?id=eq.{row}', tb)
check('b cannot read a\'s attempt', s == 200 and b == [], f'{s} {b}')
s, b = call('GET', '/rest/v1/attempts?select=user_id', tb)
check('b\'s list has none of a\'s attempts', s == 200 and all(r['user_id'] == idb for r in b), f'{s} {b}')
s, b = call('DELETE', f'/rest/v1/attempts?id=eq.{row}', tb)
check('b cannot delete a\'s attempt', refused(s, b), f'{s} {b}')
s, b = call('PATCH', f'/rest/v1/attempts?id=eq.{row}', tb, {'score': 100})
check('b cannot change a\'s score', refused(s, b), f'{s} {b}')
s, b = call('POST', '/rest/v1/attempts', tb, dict(good, user_id=ida, client_id='forge-' + uuid.uuid4().hex[:10]))
check('b cannot save an attempt into a\'s account', s >= 400, f'{s} {b}')
s, b = call('GET', f'/rest/v1/profiles?id=eq.{ida}', tb)
check('b cannot read a\'s profile', s == 200 and b == [], f'{s} {b}')
s, b = call('PATCH', f'/rest/v1/profiles?id=eq.{ida}', tb, {'first_name': 'Hacked'})
check('b cannot rename a', refused(s, b), f'{s} {b}')
s, b = call('POST', '/rest/v1/progress?on_conflict=user_id,key', ta, {'key': 'check-' + cid[:8].lower(), 'data': {'v': 1, 't': 1}}, prefer='return=representation,resolution=merge-duplicates')
check('a can save progress', s in (200, 201), f'{s} {b}')
s, b = call('POST', '/rest/v1/progress?on_conflict=user_id,key', ta, {'key': 'check-' + cid[:8].lower(), 'data': {'v': 2, 't': 2}}, prefer='return=representation,resolution=merge-duplicates')
check('a can update their own progress', s in (200, 201) and b and b[0]['data']['v'] == 2, f'{s} {b}')
s, b = call('GET', f'/rest/v1/progress?user_id=eq.{ida}', tb)
check('b cannot read a\'s progress', s == 200 and b == [], f'{s} {b}')
s, b = call('PATCH', f'/rest/v1/progress?user_id=eq.{ida}', tb, {'data': {'v': 'hacked'}})
check('b cannot change a\'s progress', refused(s, b), f'{s} {b}')
s, b = call('POST', '/rest/v1/progress', tb, {'user_id': ida, 'key': 'forged', 'data': {}})
check('b cannot save progress into a\'s account', s >= 400, f'{s} {b}')
s, b = call('POST', '/rest/v1/progress', ta, {'key': 'Bad Key!', 'data': {}})
check('refused: odd progress key', s >= 400, f'{s} {b}')
s, b = call('GET', f'/rest/v1/attempts?id=eq.{row}', ta)
check('a\'s attempt is still there and unchanged', s == 200 and len(b) == 1 and float(b[0]['score']) == 75, f'{s} {b}')

print('\nSaved reports can\'t be edited, even by their owner')
s, b = call('PATCH', f'/rest/v1/attempts?id=eq.{row}', ta, {'score': 100})
check('a cannot change their own saved score', refused(s, b), f'{s} {b}')

print('\nSigned-out visitors get nothing')
for t in ('attempts', 'profiles', 'progress'):
    s, b = call('GET', f'/rest/v1/{t}?select=*', None)
    check(f'signed out: {t} unreadable', s >= 400 or b == [], f'{s} {b}')
s, b = call('POST', '/rest/v1/attempts', None, dict(good, client_id='anon-' + uuid.uuid4().hex[:10]))
check('signed out: cannot save', s >= 400, f'{s} {b}')
s, b = call('POST', '/rest/v1/rpc/delete_my_account', None, {})
check('signed out: cannot call delete', s >= 400, f'{s} {b}')

print('\nBad data is refused')
for label, bad in [('score over 100', {'score': 150}), ('unknown test', {'test': 'hack'}),
                   ('unknown level', {'level': 'easy'}), ('odd mode', {'mode': 'DROP TABLE'}),
                   ('report too big', {'report': {'x': 'a' * 300000}}),
                   ('date in the future', {'taken_at': '2099-01-01T00:00:00Z'})]:
    s, b = call('POST', '/rest/v1/attempts', ta, dict(good, client_id='bad-' + uuid.uuid4().hex[:10], **bad))
    check(f'refused: {label}', s >= 400, f'{s} {b}')

print('\nCleaning up')
s, b = call('DELETE', f'/rest/v1/attempts?id=eq.{row}', ta)
check('a can delete their own attempt', s == 200 and len(b) == 1, f'{s} {b}')
s, b = call('DELETE', f'/rest/v1/progress?user_id=eq.{ida}', ta)
check('a can delete their own progress', s in (200, 204), f'{s} {b}')

print()
if fails:
    print(f'{len(fails)} check(s) FAILED: ' + '; '.join(fails))
    sys.exit(1)
print('ok')

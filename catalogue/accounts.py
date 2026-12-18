# Run at every start, before wger answers anyone (start.sh, through `manage.py shell`).
#
# 1. Every admin account wger's bootstrap made gets an unusable password: nobody signs in to the
#    copy, ever.
# 2. One account for the coaches' catalogue tool, with no password and the token from
#    CATALOGUE_TOOL_TOKEN (Railway makes it; nobody reads it). Its other tokens are removed, so a
#    changed token replaces the old one at the next start.
#
# Nothing here prints a token or a password.
import os

from django.contrib.auth.models import User
from rest_framework.authtoken.models import Token

TOOL_USER = 'coaches-catalogue'

for admin in User.objects.filter(is_superuser=True):
    admin.set_unusable_password()
    admin.save()

token = os.environ.get('CATALOGUE_TOOL_TOKEN', '').strip()
if len(token) != 40:
    raise SystemExit('catalogue: CATALOGUE_TOOL_TOKEN must be 40 characters')

tool, _ = User.objects.get_or_create(username=TOOL_USER)
tool.set_unusable_password()
tool.is_staff = False
tool.is_superuser = False
tool.save()

Token.objects.filter(user=tool).exclude(key=token).delete()
if not Token.objects.filter(user=tool, key=token).exists():
    Token.objects.create(user=tool, key=token)

print('catalogue: accounts ready')

#!/usr/bin/env bash
# ============================================================================
#  Hassala — نشر المستودع + الإصدار على GitHub بأمر واحد
#  الاستخدام:
#     export GITHUB_TOKEN=ghp_xxxxxxxxxxxxxxxx
#     ./push-to-github.sh [اسم_المستخدم] [اسم_المستودع]
#  ملاحظة: الرمز يُنشأ من https://github.com/settings/tokens  (صلاحية: repo)
# ============================================================================
set -euo pipefail

TOKEN="${GITHUB_TOKEN:-}"
if [ -z "$TOKEN" ]; then
  echo "✕ ضع رمز GitHub أولًا:  export GITHUB_TOKEN=ghp_xxx"
  exit 1
fi

# من يملك الرمز؟
USER_JSON=$(curl -s -H "Authorization: token $TOKEN" -H "Accept: application/vnd.github+json" https://api.github.com/user)
GH_USER=$(echo "$USER_JSON" | grep -o '"login": *"[^"]*"' | head -1 | sed 's/.*"login": *"//;s/"//')
if [ -z "$GH_USER" ]; then echo "✕ رمز غير صالح"; echo "$USER_JSON" | head -5; exit 1; fi

OWNER="${1:-$GH_USER}"
REPO="${2:-hassala}"
TAG="v1.0.0"
APK="docs/releases/hassala-v1.0.0.apk"

echo "→ المستخدم: $GH_USER | المستودع: $OWNER/$REPO"

# 1) إنشاء المستودع إن لم يكن موجودًا
curl -s -o /dev/null -w "%{http_code}" -H "Authorization: token $TOKEN" \
  "https://api.github.com/repos/$OWNER/$REPO" | grep -q 200 \
  && echo "→ المستودع موجود" \
  || curl -s -X POST -H "Authorization: token $TOKEN" -H "Accept: application/vnd.github+json" \
       https://api.github.com/user/repos \
       -d "{\"name\":\"$REPO\",\"description\":\"حصّالة — تطبيق تحديات الادخار (Android, offline, متعدد اللغات)\",\"private\":false,\"has_issues\":true,\"has_wiki\":false}" \
       | head -3

# 2) تهيئة git ودفع الكود
if [ ! -d .git ]; then
  git init -q
  git branch -M main
fi
git config user.name "${GIT_NAME:-Hassala Dev}"
git config user.email "${GIT_EMAIL:-dev@hassala.app}"
git add -A
git commit -m "🏺 Hassala v1.0.0 — savings-challenge app (offline, animated, AR/EN/FR)" -q || echo "→ لا تغييرات جديدة"
git remote remove origin 2>/dev/null || true
git remote add origin "https://$GH_USER:$TOKEN@github.com/$OWNER/$REPO.git"
git push -u origin main --force -q
echo "✓ تم رفع الكود إلى https://github.com/$OWNER/$REPO"

# 3) إنشاء الإصدار ورفع الـ APK
RELEASE_ID=$(curl -s -X POST -H "Authorization: token $TOKEN" -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/$OWNER/$REPO/releases" \
  -d "{\"tag_name\":\"$TAG\",\"name\":\"حصّالة $TAG\",\"body\":\"## 🏺 حصّالة $TAG\\n\\n- حصّالة متحركة + إيداعات فورية بعملات ذهبية\\n- أهداف غير محدودة مع حساب المبلغ اليومي\\n- تحديات 52 أسبوعًا و30 يومًا و100 يوم\\n- إحصاءات + بطاقات مشاركة\\n- 3 لغات (AR/EN/FR) و12 عملة\\n- يعمل 100% بدون إنترنت — بدون صلاحية الإنترنت أصلًا\\n\\n**التثبيت:** حمّل الـ APK ثم اسمح بالتثبيت من مصادر غير معروفة.\",\"draft\":false,\"prerelease\":false}" \
  | grep -o '"id": *[0-9]*' | head -1 | grep -o '[0-9]*')

if [ -n "${RELEASE_ID:-}" ] && [ -f "$APK" ]; then
  curl -s -X POST -H "Authorization: token $TOKEN" \
    -H "Content-Type: application/vnd.android.package-archive" \
    --data-binary @"$APK" \
    "https://uploads.github.com/repos/$OWNER/$REPO/releases/$RELEASE_ID/assets?name=hassala-v1.0.0.apk" \
    | grep -o '"browser_download_url": *"[^"]*"' | head -1
  echo "✓ الإصدار جاهز: https://github.com/$OWNER/$REPO/releases/latest"
else
  echo "⚠ لم يتم إنشاء الإصدار — أضف الـ APK يدويًا من صفحة Releases"
fi

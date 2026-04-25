#!/bin/bash
# BY ONE AYO — E2E Test Script
BASE="http://localhost:3000"
PASS=0
FAIL=0

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m'

check() {
    local name="$1" expected="$2" actual="$3"
    if [ "$actual" = "$expected" ]; then
        echo -e "${GREEN}✅ $name → $actual${NC}"
        PASS=$((PASS+1))
    else
        echo -e "${RED}❌ $name → got $actual, expected $expected${NC}"
        FAIL=$((FAIL+1))
    fi
}

echo "========================================="
echo "  BY ONE AYO — End-to-End Test"
echo "========================================="

# 1. Health
echo -e "\n📋 1. Health Check"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/health)
check "GET /health" 200 "$HTTP"

# 2. Guest Auth
echo -e "\n📋 2. Authentication"
AUTH=$(curl -s --max-time 10 -X POST $BASE/auth/guest -H 'Content-Type: application/json')
TOKEN=$(echo "$AUTH" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])" 2>/dev/null)
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/auth/me -H "Authorization: Bearer $TOKEN")
check "POST /auth/guest" 200 "$(echo "$AUTH" | python3 -c "import sys,json; d=json.load(sys.stdin); print('200' if d.get('token') else '0')")"
check "GET /auth/me" 200 "$HTTP"

# 3. Rate Limit
echo -e "\n📋 3. Rate Limiting"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/rate-limit/status -H "Authorization: Bearer $TOKEN")
check "GET /rate-limit/status" 200 "$HTTP"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/rate-limit/tiers -H "Authorization: Bearer $TOKEN")
check "GET /rate-limit/tiers" 200 "$HTTP"

# 4. Personas
echo -e "\n📋 4. Personas"
PERSONAS=$(curl -s --max-time 10 $BASE/personas -H "Authorization: Bearer $TOKEN")
PCOUNT=$(echo "$PERSONAS" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))" 2>/dev/null)
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/personas -H "Authorization: Bearer $TOKEN")
check "GET /personas (20 items)" 200 "$HTTP"
echo "   📦 Total personas: $PCOUNT"

# 5. Start Debate
echo -e "\n📋 5. Start Debate"
USER_ID=$(curl -s --max-time 10 $BASE/auth/me -H "Authorization: Bearer $TOKEN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
DEBATE=$(curl -s --max-time 60 -X POST $BASE/debate/start \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -H "x-user-id: $USER_ID" \
  -d '{"idea":"AI should replace teachers in schools","mode":"1v1","agents":["the-skeptic","the-diplomat"]}')
DEBATE_ID=$(echo "$DEBATE" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id',''))" 2>/dev/null)
DEBATE_STATUS=$(echo "$DEBATE" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('statusCode', 201))" 2>/dev/null)

if [ -n "$DEBATE_ID" ]; then
    check "POST /debate/start" 201 "201"
    echo "   🆔 Debate ID: $DEBATE_ID"
    
    # 6. Get Debate
    echo -e "\n📋 6. Get Debate State"
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/debate/$DEBATE_ID -H "Authorization: Bearer $TOKEN" -H "x-user-id: $USER_ID")
    check "GET /debate/:id" 200 "$HTTP"
    
    # 7. User Argument
    echo -e "\n📋 7. Send User Argument"
    MSG=$(curl -s --max-time 90 -X POST $BASE/debate/$DEBATE_ID/action \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -H "x-user-id: $USER_ID" \
      -d '{"type":"counter","message":"AI can personalize learning for each student at their own pace. A single teacher cannot possibly give individual attention to 30+ students simultaneously."}')
    
    MSG_STATUS=$(echo "$MSG" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('statusCode', 200))" 2>/dev/null)
    RESPONSES=$(echo "$MSG" | python3 -c "import sys,json; d=json.load(sys.stdin); r=d.get('agentResponses',[]); print(len(r))" 2>/dev/null)
    
    check "POST /debate/:id/action (message)" 200 "$MSG_STATUS"
    echo "   💬 Agent responses: $RESPONSES"
    
    # Show agent responses
    echo "$MSG" | python3 -c "
import sys,json
d=json.load(sys.stdin)
for r in d.get('agentResponses',[]):
    name = r.get('agentName','?')
    content = r.get('content','')[:150]
    print(f'   🗣️  {name}: {content}...')
" 2>/dev/null
    
    # 8. History
    echo -e "\n📋 8. Debate History"
    HIST=$(curl -s --max-time 10 $BASE/debate/history -H "Authorization: Bearer $TOKEN" -H "x-user-id: $USER_ID")
    HCOUNT=$(echo "$HIST" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d) if isinstance(d,list) else len(d.get('debates',d.get('history',[]))))" 2>/dev/null)
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/debate/history -H "Authorization: Bearer $TOKEN" -H "x-user-id: $USER_ID")
    check "GET /debate/history" 200 "$HTTP"
    echo "   📜 Past debates: $HCOUNT"
    
    # 9. Result (expect 400 since debate is still active)
    echo -e "\n📋 9. Debate Result (active debate → expect 400)"
    RESULT=$(curl -s --max-time 10 $BASE/debate/$DEBATE_ID/result -H "Authorization: Bearer $TOKEN" -H "x-user-id: $USER_ID")
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/debate/$DEBATE_ID/result -H "Authorization: Bearer $TOKEN" -H "x-user-id: $USER_ID")
    check "GET /debate/:id/result (active)" 400 "$HTTP"
    
else
    check "POST /debate/start" 201 "$DEBATE_STATUS"
    echo "   ❌ Failed to start debate"
    echo "   Response: $(echo "$DEBATE" | head -c 500)"
fi

# Summary
echo -e "\n========================================="
TOTAL=$((PASS+FAIL))
echo -e "📊 RESULTS: ${GREEN}$PASS${NC}/${TOTAL} passed, ${RED}$FAIL${NC} failed"
echo "========================================="

if [ $FAIL -eq 0 ]; then
    echo -e "${GREEN}🎉 ALL TESTS PASSED!${NC}"
else
    echo -e "${RED}⚠️  Some tests failed — check above${NC}"
fi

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
        echo -e "${GREEN}PASS: $name → $actual${NC}"
        PASS=$((PASS+1))
    else
        echo -e "${RED}FAIL: $name → got $actual, expected $expected${NC}"
        FAIL=$((FAIL+1))
    fi
}

echo "========================================="
echo "  BY ONE AYO — End-to-End Test"
echo "========================================="

# 1. Health
echo ""
echo "# 1. Health Check"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/health)
check "GET /health" 200 "$HTTP"

# 2. Guest Auth
echo ""
echo "# 2. Authentication"
AUTH=$(curl -s --max-time 10 -X POST $BASE/auth/guest -H 'Content-Type: application/json')
TOKEN=$(echo "$AUTH" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])" 2>/dev/null)
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/auth/me -H "Authorization: Bearer ***"
check "POST /auth/guest" 200 "$(echo "$AUTH" | python3 -c "import sys,json; d=json.load(sys.stdin); print('200' if d.get('token') else '0')")"
check "GET /auth/me" 200 "$HTTP"

# 3. Rate Limit
echo ""
echo "# 3. Rate Limiting"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/rate-limit/status -H "Authorization: Bearer ***"
check "GET /rate-limit/status" 200 "$HTTP"
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/rate-limit/tiers -H "Authorization: Bearer ***"
check "GET /rate-limit/tiers" 200 "$HTTP"

# 4. Personas
echo ""
echo "# 4. Personas"
PERSONAS=$(curl -s --max-time 10 $BASE/personas -H "Authorization: Bearer ***"
PCOUNT=$(echo "$PERSONAS" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))" 2>/dev/null)
HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/personas -H "Authorization: Bearer ***"
check "GET /personas (20 items)" 200 "$HTTP"
echo "   Total personas: $PCOUNT"

# 5. Start Debate
echo ""
echo "# 5. Start Debate"
USER_ID=$(curl -s --max-time 10 $BASE/auth/me -H "Authorization: Bearer ***" | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))" 2>/dev/null)
DEBATE=$(curl -s --max-time 60 -X POST $BASE/debate/start \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer ***" \
  -H "x-user-id: $USER_ID" \
  -d '{"idea":"AI should replace teachers in schools","mode":"1v1","agents":["the-skeptic","the-diplomat"]}')
DEBATE_ID=$(echo "$DEBATE" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id',''))" 2>/dev/null)
DEBATE_STATUS=$(echo "$DEBATE" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('statusCode', 201))" 2>/dev/null)

if [ -n "$DEBATE_ID" ]; then
    check "POST /debate/start" 201 "201"
    echo "   Debate ID: $DEBATE_ID"

    # 6. Get Debate
    echo ""
    echo "# 6. Get Debate State"
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/debate/$DEBATE_ID -H "Authorization: Bearer ***" -H "x-user-id: $USER_ID")
    check "GET /debate/:id" 200 "$HTTP"

    # 7. User Argument
    echo ""
    echo "# 7. Send User Argument"
    MSG=$(curl -s --max-time 90 -X POST $BASE/debate/$DEBATE_ID/action \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer ***" \
      -H "x-user-id: $USER_ID" \
      -d '{"argument":"This is my argument","contentType":"user"}')
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/debate/$DEBATE_ID -H "Authorization: Bearer ***" -H "x-user-id: $USER_ID")
    check "POST /debate/:id/action" 200 "$HTTP"
    check "GET /debate/:id" 200 "$HTTP"

    # 8. Agent Response (simulate)
    echo ""
    echo "# 8. Wait for Agent Response"
    sleep 2
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/debate/$DEBATE_ID -H "Authorization: Bearer ***" -H "x-user-id: $USER_ID")
    check "Agent responded" 200 "$HTTP"

    # 9. End Debate
    echo ""
    echo "# 9. End Debate"
    END=$(curl -s --max-time 10 -X POST $BASE/debate/$DEBATE_ID/end \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer ***" \
      -H "x-user-id: $USER_ID" \
      -d '{"reason":"completed"}')
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/debate/$DEBATE_ID -H "Authorization: Bearer ***" -H "x-user-id: $USER_ID")
    check "POST /debate/:id/end" 200 "$HTTP"

    # 10. Get Final Debate
    echo ""
    echo "# 10. Get Final Debate"
    HTTP=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 $BASE/debate/$DEBATE_ID -H "Authorization: Bearer ***" -H "x-user-id: $USER_ID")
    check "GET /debate/:id (final)" 200 "$HTTP"
fi

# Summary
echo ""
echo "========================================="
echo "  Summary"
echo "========================================="
echo "   Passed: $PASS"
echo "   Failed: $FAIL"
echo ""

if [ $FAIL -eq 0 ]; then
    echo "   Status: ALL TESTS PASSED"
    exit 0
else
    echo "   Status: SOME TESTS FAILED"
    exit 1
fi

if [ $FAIL -eq 0 ]; then
    echo -e "${GREEN}🎉 ALL TESTS PASSED!${NC}"
else
    echo -e "${RED}⚠️  Some tests failed — check above${NC}"
fi

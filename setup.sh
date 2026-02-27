#!/bin/bash
# ═══════════════════════════════════════════
# WashAI Setup Script
# One-command bootstrap for the OpenClaw-powered
# mobile detailing operations platform.
# ═══════════════════════════════════════════

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${CYAN}"
echo "═══════════════════════════════════════════"
echo "  WASHAI — OpenClaw Agent Platform Setup"
echo "═══════════════════════════════════════════"
echo -e "${NC}"

# ─── Check Prerequisites ───

check_cmd() {
  if ! command -v "$1" &>/dev/null; then
    echo -e "${RED}✗ $1 not found.${NC} Install with: ${YELLOW}$2${NC}"
    return 1
  fi
  echo -e "${GREEN}✓${NC} $1 found"
  return 0
}

MISSING=0
check_cmd python3 "sudo pacman -S python" || MISSING=1
check_cmd pip "sudo pacman -S python-pip" || check_cmd pip3 "sudo pacman -S python-pip" || MISSING=1
check_cmd node "sudo pacman -S nodejs" || MISSING=1
check_cmd npm "sudo pacman -S npm" || MISSING=1

if [ $MISSING -eq 1 ]; then
  echo ""
  echo -e "${YELLOW}Missing dependencies. On Arch Linux, run:${NC}"
  echo -e "  sudo pacman -S python-pip npm"
  echo ""
  echo -e "Then re-run this script: ${CYAN}./setup.sh${NC}"
  exit 1
fi

echo ""

# ─── Backend Setup ───

echo -e "${CYAN}Setting up backend...${NC}"

cd "$(dirname "$0")/backend"

python3 -m venv venv 2>/dev/null || python -m venv venv
source venv/bin/activate

pip install -r requirements.txt --quiet
echo -e "${GREEN}✓${NC} Backend dependencies installed"

# Create .env from example if it doesn't exist
if [ ! -f .env ]; then
  cp .env.example .env
  echo -e "${YELLOW}⚠${NC} Created .env from template — ${YELLOW}add your ANTHROPIC_API_KEY${NC}"
  echo -e "  Edit: ${CYAN}backend/.env${NC}"
else
  echo -e "${GREEN}✓${NC} .env already exists"
fi

cd ..

# ─── Frontend Setup ───

echo -e "${CYAN}Setting up frontend...${NC}"

cd frontend
npm install --silent 2>&1 | tail -3
echo -e "${GREEN}✓${NC} Frontend dependencies installed"

cd ..

# ─── Done ───

echo ""
echo -e "${CYAN}═══════════════════════════════════════════${NC}"
echo -e "${GREEN}Setup complete!${NC}"
echo -e "${CYAN}═══════════════════════════════════════════${NC}"
echo ""
echo -e "To start the platform:"
echo ""
echo -e "  ${YELLOW}1.${NC} Add your Anthropic API key to ${CYAN}backend/.env${NC}"
echo ""
echo -e "  ${YELLOW}2.${NC} Start the backend:"
echo -e "     ${CYAN}cd backend && source venv/bin/activate && uvicorn main:app --reload --port 8000${NC}"
echo ""
echo -e "  ${YELLOW}3.${NC} Start the frontend (new terminal):"
echo -e "     ${CYAN}cd frontend && npm run dev${NC}"
echo ""
echo -e "  ${YELLOW}4.${NC} Open ${CYAN}http://localhost:5173${NC}"
echo ""
echo -e "The Agent Chat is the primary interface — talk to WashAI to run your business."
echo ""

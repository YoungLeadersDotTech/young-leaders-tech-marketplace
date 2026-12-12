#!/usr/bin/env bash
# Runs in a new terminal tab the Dashboard opened (marketplace-dashboard, the
# sessions sidebar's "Open" button): attach to a background Claude session, or
# to a tmux session, then leave a login shell behind so the tab stays usable.
# Usage: open-in-tab.sh attach <job id> | open-in-tab.sh tmux <session name> | open-in-tab.sh folder <absolute folder>
# Every CLAUDE* variable but CLAUDE_CONFIG_DIR is dropped first, in case the
# terminal app hands a new tab some of the opening session's environment
# (CLAUDE_CODE_CHILD_SESSION would turn transcript saving off; the same guard as
# terminal-session-snapshot's restore). CLAUDE_CONFIG_DIR stays: it says where
# the session records are, which `claude attach` needs to find the job.
set -u
mode="${1:-}"
target="${2:-}"
for v in ${!CLAUDE@}; do
  [ "${v}" = CLAUDE_CONFIG_DIR ] || unset "${v}"
done
# folder (panel contract 8, a tree node's Open in terminal button): change to the folder and leave a login shell there, nothing else runs.
# The folder must be an absolute path of plain characters (no space, quote or "..") that exists; anything else leaves the shell where the tab began.
if [ "${mode}" = folder ]; then
  case "${target}" in
    /*) ;;
    *) echo "open-in-tab: not a usable folder: ${target}" >&2; exec "${SHELL:-/bin/zsh}" -l ;;
  esac
  case "${target}" in
    *[!A-Za-z0-9_.@/-]*|*/../*|*/..) echo "open-in-tab: not a usable folder: ${target}" >&2; exec "${SHELL:-/bin/zsh}" -l ;;
    *) ;;
  esac
  cd -- "${target}" 2>/dev/null || echo "open-in-tab: not a usable folder: ${target}" >&2
  exec "${SHELL:-/bin/zsh}" -l
fi
# The commands below are POSIX shell text: a login shell that is not one (fish) runs them through zsh.
posix_sh="${SHELL:-/bin/zsh}"
case "${posix_sh##*/}" in
  zsh|bash|sh|ksh|dash) ;;
  *) posix_sh=/bin/zsh ;;
esac
# A name starting with "-" would reach claude or tmux as an option.
case "${target}" in
  ''|-*|*[!A-Za-z0-9_.-]*) echo "open-in-tab: not a usable name: ${target}" >&2; exec "${SHELL:-/bin/zsh}" -l ;;
  *) ;;
esac
# Through an interactive login shell: a tab's own command starts with the app's
# bare PATH. Homebrew (tmux) comes from the login files, but ~/.local/bin
# (claude) is often only added by the interactive ones (seen live 2026-11-14:
# with -lc alone, claude was not found and the tab fell straight to a shell).
case "$mode" in
  attach) "${posix_sh}" -lic 'command -v claude >/dev/null 2>&1 || PATH="$HOME/.local/bin:$PATH"; claude attach "$1"' open-in-tab "$target" ;;
  tmux) "${posix_sh}" -lic 'tmux attach -t "=$1"' open-in-tab "$target" ;;
  *) echo "usage: open-in-tab.sh attach <job id> | tmux <session name> | folder <absolute folder>" >&2 ;;
esac
exec "${SHELL:-/bin/zsh}" -l

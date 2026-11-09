# shellcheck shell=sh
# Installed as /etc/profile.d/hii.sh. Debian's /etc/profile resets PATH for
# every login shell (`bash -l`, `docker exec <c> bash -l`, ssh, the terminal
# tool's background `bash -lic`), dropping the image's ENV PATH dirs, so bare
# `hii` exits 127 there. Put them back in the ENV PATH order; dirs a login
# PATH already lists keep their position.
for __hii_p in /opt/data/.local/bin /opt/hii/.venv/bin /opt/hii/bin; do
    case ":$PATH:" in
        *":$__hii_p:"*) ;;
        *) PATH="$__hii_p:$PATH" ;;
    esac
done
unset __hii_p
export PATH

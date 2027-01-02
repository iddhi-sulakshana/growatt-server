#!/system/bin/sh
# Runs the shop server on a rooted Android phone. Lives at /data/growatt/growatt.sh; run as root:
#   growatt.sh start | stop | restart | status | logs <service> [lines]
# deploy.sh uses `install` (reads rootfs.tar.xz on stdin; = `unpack` + `activate`).
# `boot` is what /data/adb/service.d/growatt.sh calls after a reboot.
#
#   /data/growatt/rootfs   the system (replaced by every install)
#   /data/growatt/state    settings, certificate, broker sessions, logs (kept; /srv/growatt inside)

BB=/data/adb/magisk/busybox
BASE=/data/growatt
ROOT=$BASE/rootfs
STATE=$BASE/state

# Use Magisk's busybox for every tool, and init's mount namespace so mounts outlive this shell.
if [ -z "$GROWATT_REEXEC" ]; then
  export GROWATT_REEXEC=1 ASH_STANDALONE=1
  exec $BB nsenter -t 1 -m -- $BB sh "$BASE/growatt.sh" "$@"
fi

log() { echo "$(date '+%F %T') $*"; }
die() { log "$*"; exit 1; }

# PIDs running inside the chroot at $1, found by their root directory, never by name.
pids_in() { ls -ld /proc/[0-9]*/root 2>/dev/null | sed -n "s#.*/proc/\([0-9]*\)/root -> $1\$#\1#p"; }
mounted() { grep -q " $1 " /proc/mounts; }

mount_in() {
  mkdir -p "$1/dev" "$1/proc" "$1/srv/growatt"
  mounted "$1/dev" || mount -o bind /dev "$1/dev" || return 1
  mounted "$1/proc" || mount -t proc proc "$1/proc" || return 1
  [ "$2" = state ] || return 0
  mounted "$1/srv/growatt" || mount -o bind "$STATE" "$1/srv/growatt" || return 1
}
umount_in() {
  for m in srv/growatt proc dev; do
    if mounted "$1/$m"; then umount "$1/$m" || return 1; fi
  done
}
# /dev and the state folder are bind-mounted into the tree, so never delete it while anything is.
remove_tree() {
  [ -e "$1" ] || return 0
  umount_in "$1" || die "can't unmount $1"
  grep -q " $1/" /proc/mounts && die "something is still mounted under $1; not deleting it"
  rm -rf "$1"
}
in_chroot() {
  r=$1; shift
  env -i PATH=/venv/bin:/usr/local/bin:/usr/local/sbin:/usr/sbin:/usr/bin:/sbin:/bin \
    LANG=C.UTF-8 HOME=/root $BB chroot "$r" "$@"
}

start() {
  [ -f "$STATE/growatt.env" ] || die "missing $STATE/growatt.env (see growatt.env.example)"
  [ -n "$(pids_in $ROOT)" ] && { log "already running"; return 0; }
  mkdir -p "$STATE/log"; chmod 700 "$BASE"; chmod 755 "$STATE"; chmod 600 "$STATE/growatt.env"
  mount_in "$ROOT" state || die "mount failed"
  printf 'nameserver 192.168.1.1\nnameserver 1.1.1.1\n' > "$ROOT/etc/resolv.conf"
  # Keep the CPU awake with the screen off, also on battery during a power cut.
  echo growatt > /sys/power/wake_lock
  # Android's low-memory killer should take apps first, but still be able to stop a runaway service.
  echo -900 > /proc/self/oom_score_adj
  # `exec` drops this shell's own output first; otherwise an adb session that ran it never ends.
  ( exec </dev/null >"$STATE/log/boot.log" 2>&1; in_chroot "$ROOT" setsid growatt-boot ) &
  log "started"
}

stop() {
  for p in $(pids_in $ROOT); do
    grep -q '^runsvdir' "/proc/$p/cmdline" 2>/dev/null && kill -HUP "$p"
  done
  i=0
  while [ -n "$(pids_in $ROOT)" ] && [ $i -lt 20 ]; do
    [ $i -eq 10 ] && kill $(pids_in $ROOT) 2>/dev/null
    sleep 1; i=$((i + 1))
  done
  left=$(pids_in $ROOT); [ -n "$left" ] && kill -9 $left 2>/dev/null && sleep 1
  umount_in "$ROOT" || die "can't unmount $ROOT"
  echo growatt > /sys/power/wake_unlock 2>/dev/null
  log "stopped"
}

unpack() {
  new=$BASE/rootfs.new
  remove_tree "$new"; mkdir -p "$new"
  log "receiving and unpacking"
  xzcat | tar x -C "$new" && [ -x "$new/usr/local/bin/growatt-boot" ] \
    || die "unpack failed; the running version is unchanged"
}

# Tests the unpacked version, then swaps it in. The previous one stays in rootfs.old; to go back:
# growatt.sh stop, swap the two folders, growatt.sh start.
activate() {
  new=$BASE/rootfs.new; old=$BASE/rootfs.old
  [ -d "$new" ] || die "nothing to activate"
  log "testing the GroBro patch"
  mount_in "$new" || die "mount failed"
  in_chroot "$new" sh -c 'cd /app && python -m pytest -q -p no:cacheprovider /opt/grobro-tests' \
    || { umount_in "$new"; die "tests failed; the running version is unchanged"; }
  umount_in "$new" || die "can't unmount $new"
  stop
  remove_tree "$old"
  [ -d "$ROOT" ] && mv "$ROOT" "$old"
  mv "$new" "$ROOT"
  log "installed"
  [ -f "$STATE/growatt.env" ] && start
}

boot() {
  i=0; while [ "$(getprop sys.boot_completed)" != 1 ] && [ $i -lt 180 ]; do sleep 2; i=$((i + 2)); done
  # The backend logs in to Growatt when it starts, so give Wi-Fi up to 2 minutes to connect.
  i=0; while ! ip -4 addr show wlan0 | grep -q 'inet ' && [ $i -lt 120 ]; do sleep 2; i=$((i + 2)); done
  log "boot: wlan0 $(ip -4 addr show wlan0 | sed -n 's/.*inet \([0-9.]*\).*/\1/p')"
  start
}

case $1 in
  start|stop|boot|unpack|activate) $1 ;;
  restart) stop; start ;;
  install) unpack; activate ;;
  status) in_chroot "$ROOT" sh -c 'sv status /etc/service/*' ;;
  logs) [ -n "$2" ] || die "which service? $(ls $ROOT/etc/service | tr '\n' ' ')"
        tail -n "${3:-50}" "$STATE/log/$2/current" ;;
  *) sed -n '2,5p' "$BASE/growatt.sh"; exit 2 ;;
esac

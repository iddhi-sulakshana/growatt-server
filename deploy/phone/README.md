# Shop server on a rooted Android phone

Runs the whole shop server (Mosquitto, the patched GroBro, the backend, and nginx with the
dashboard) on an old arm64 Android phone instead of a PC. First used on a Huawei Nova 2i
(RNE-L22, Android 8, kernel 4.4, Magisk 31).

The phone has no Docker, and its kernel is too old for it. So the image is built on a computer,
exported as a plain folder of files, and run on the phone in a chroot. `runit` starts the
services and restarts any that stop.

| On the phone | What it is |
|---|---|
| `/data/growatt/rootfs` | the system; every deploy replaces it and keeps the last one in `rootfs.old` |
| `/data/growatt/state` | `growatt.env`, the broker's certificate and sessions, logs; deploys keep it |
| `/data/growatt/growatt.sh` | `start`, `stop`, `restart`, `status`, `logs <service> [lines]` |
| `/data/adb/service.d/growatt.sh` | starts the server after a reboot, without unlocking the phone |

| Port | Service |
|---|---|
| 80 | dashboard and API, `http://growatt.lan` |
| 7006 | Mosquitto over TLS, for the Growatt dongles |
| 1883 | Mosquitto with logins, for GroBro, the backend and read-only tools |

## First-time setup

1. Root the phone with Magisk, turn on USB debugging, and allow root for the shell.
2. In the router, reserve an IP address for the phone (DHCP static IP) and point `growatt.lan`
   to it (static DNS).
3. Copy `growatt.env.example`, fill it in, and put it on the phone:

   ```bash
   adb shell 'su -c "mkdir -p /data/growatt/state; umask 077; cat > /data/growatt/state/growatt.env"' < growatt.env
   ```

4. Deploy (needs Docker and `adb` on the computer):

   ```bash
   deploy/phone/deploy.sh 192.168.1.5:5555
   ```

5. Point each dongle at the phone's **IP address**, not at `growatt.lan`: Growatt portal → data
   logger → Datalogger Setting (or the ShinePhone app over Bluetooth), server `192.168.1.5`, port
   `7006`. Given a name, the dongle only accepts a certificate from a public authority and drops
   the connection (`tlsv1 alert access denied` in the Mosquitto log). Given an IP address, it
   accepts this self-signed one. The portal only works while the dongle can reach the Growatt cloud.

To change a setting later, edit `growatt.env` on the phone and run `growatt.sh restart`.

## Android details that matter

- **Network access:** Android only lets members of group 3003 (`AID_INET`) open sockets, so the
  image puts every non-root service user in it. Without it, connections and DNS just fail.
- **Sleep:** `growatt.sh start` holds a wake lock, so the server keeps running with the screen off
  and on battery. Keep the phone on its charger.
- **Deleting a rootfs by hand:** run `growatt.sh stop` first. While it runs, the phone's real
  `/dev` and the state folder are mounted inside `rootfs`, and `rm -rf` would delete them.

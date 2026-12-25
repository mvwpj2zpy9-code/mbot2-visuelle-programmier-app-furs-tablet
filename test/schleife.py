# Fährt die Befehle aus js/schleife.js in einer nachgestellten Welt. Läuft in Python und in
# MicroPython 1.11, der Fassung auf dem Roboter. Bekommt die Welt als JSON über die Eingabe.
# sicht: cm vorne aus der Uhr (ms), der Richtung (Grad) und dem Weg (cm). Der Sensor hinkt 40 ms
# hinterher, rauscht, misst unter 5 cm nichts, und bei -1 fällt er aus.
import sys
try:
    import ujson as json
except ImportError:
    import json
w = json.loads(sys.stdin.read())
uhr = grad = ort = l = r = 0
sicht = eval("lambda uhr, grad, ort: " + w["sicht"])
motor, frueher, abstaende, toene, zufall = [], [sicht(0, 0, 0)] * 40, [], [], [7]

def schlafe(ms):
    global uhr, grad, ort
    for i in range(ms):
        uhr += 1
        ort += 0.34 * (l - r) / 2000
        grad += 57.29578 * 0.34 * (l + r) / 11700
        d = sicht(uhr, grad, ort)
        abstaende.append(d)
        frueher.append(d if d >= 5 or d < 0 else 300)
        frueher.pop(0)
        if uhr == w["halt"]:
            for befehl in w["stopp"]:
                eval(befehl, welt)

def fahre(a, b):
    global l, r
    motor.append([a, b, uhr])
    l, r = a, b

def weite(i):
    schlafe(1)
    d = frueher[0]
    if d < 0:
        raise RuntimeError("kein Sensor")
    zufall[0] = (zufall[0] * 1103515245 + 12345) % 2147483648
    return d + 0.3 * (zufall[0] / 1073741824 - 1) if d < 300 else d

def farbe(k, i):
    schlafe(2)
    if w["kaputt"]:
        raise RuntimeError("maximum recursion depth exceeded")
    for von, bis, name, viele in w["streifen"]:
        if von <= ort <= bis and ("L2", "L1", "R1", "R2").index(k) < viele:
            return name
    return "white"

def ton(hoehe, dauer):
    toene.append([uhr, dauer])
    schlafe(int(dauer * 1000) + w["tonlast"])

class Modul:
    pass

cyberpi, mbot2 = Modul(), Modul()
cyberpi.ultrasonic2, cyberpi.quad_rgb_sensor, cyberpi.audio = Modul(), Modul(), Modul()
cyberpi.ultrasonic2.get, cyberpi.quad_rgb_sensor.get_color_sta, cyberpi.audio.play_tone = weite, farbe, ton
mbot2.drive_speed, mbot2.EM_stop = fahre, lambda was: fahre(0, 0)
welt = {"cyberpi": cyberpi, "mbot2": mbot2}
runde = fehler = None
try:
    for befehl in w["befehle"]:
        runde = eval(befehl, welt)
except RuntimeError as e:
    fehler = str(e)
print(json.dumps({"runde": runde, "fehler": fehler, "grad": grad, "cm": ort, "motor": motor, "uhr": uhr, "abstaende": abstaende[::50], "toene": toene}))

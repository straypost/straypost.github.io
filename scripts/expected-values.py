"""Works out the expected distances and scores in tests/expected.json.

Deliberately independent of the app: a vector angle instead of haversine, and exact
decimals instead of floats. Run: python3 scripts/expected-values.py
"""
import json, math
from decimal import Decimal as D, ROUND_HALF_UP, getcontext
from pathlib import Path

getcontext().prec = 40
R = 6371.0088

def vector(p):
    lat, lng = map(math.radians, p)
    return (math.cos(lat) * math.cos(lng), math.cos(lat) * math.sin(lng), math.sin(lat))

def distance(a, b):
    x, y = vector(a), vector(b)
    cross = (x[1]*y[2] - x[2]*y[1], x[2]*y[0] - x[0]*y[2], x[0]*y[1] - x[1]*y[0])
    return R * math.atan2(math.sqrt(sum(i * i for i in cross)), sum(i * j for i, j in zip(x, y)))

pairs = [
    ((38.7139, -9.1394), (38.7139, -9.1394)), ((52.52, 13.405), (48.8566, 2.3522)),
    ((-33.8688, 151.2093), (51.5074, -0.1278)), ((0, 179.5), (0, -179.5)),
    ((89.9, 0), (89.9, 180)), ((0, 0), (0, 180)),
    ((64.1466, -21.9426), (-54.8019, -68.303)), ((10, 20), (10.0005, 20)),
]
kms = ['0', '0.05', '0.1', '0.100001', '0.5', '1', '10', '100', '500', '878.5', '1800', '3600', '5000', '10000', '20015']

def score(km, factor):
    base = D(1000) if D(km) <= D('0.1') else D(1000) * (-D(km) / D(1800)).exp()
    return int((base * D(factor)).quantize(D(1), ROUND_HALF_UP))

out = {
    'distances': [{'a': a, 'b': b, 'km': distance(a, b)} for a, b in pairs],
    'scores': [{'km': float(k), 'scores': [score(k, f) for f in ('1', '0.8', '0.6')]} for k in kms],
}
path = Path(__file__).parent.parent / 'tests' / 'expected.json'
path.write_text(json.dumps(out, indent=1) + '\n')
print(f'Wrote {path}')

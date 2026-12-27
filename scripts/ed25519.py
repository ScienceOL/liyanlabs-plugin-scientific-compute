import hashlib

ED25519_PRIME = (1 << 255) - 19
ED25519_ORDER = (1 << 252) + 27742317777372353535851937790883648493
ED25519_CURVE_D = (-121665 * pow(121666, -1, ED25519_PRIME)) % ED25519_PRIME
ED25519_SQRT_M1 = pow(2, (ED25519_PRIME - 1) // 4, ED25519_PRIME)


def _recover_x(coord_y, sign_bit):
    if coord_y >= ED25519_PRIME:
        raise ValueError("invalid Ed25519 y coordinate")
    y_squared = (coord_y * coord_y) % ED25519_PRIME
    x_squared = ((y_squared - 1) * pow(ED25519_CURVE_D * y_squared + 1, -1, ED25519_PRIME)) % ED25519_PRIME
    if x_squared == 0:
        if sign_bit:
            raise ValueError("invalid Ed25519 sign bit for zero x")
        return 0
    coord_x = pow(x_squared, (ED25519_PRIME + 3) // 8, ED25519_PRIME)
    if (coord_x * coord_x - x_squared) % ED25519_PRIME != 0:
        coord_x = (coord_x * ED25519_SQRT_M1) % ED25519_PRIME
    if (coord_x * coord_x - x_squared) % ED25519_PRIME != 0:
        raise ValueError("point is not on Ed25519 curve")
    return ED25519_PRIME - coord_x if (coord_x & 1) != sign_bit else coord_x


def _base_point():
    base_y = (4 * pow(5, -1, ED25519_PRIME)) % ED25519_PRIME
    base_x = _recover_x(base_y, 0)
    return (base_x, base_y, 1, (base_x * base_y) % ED25519_PRIME)


ED25519_BASE = _base_point()
ED25519_IDENTITY = (0, 1, 1, 0)


def _point_add(left, right):
    left_x, left_y, left_z, left_t = left
    right_x, right_y, right_z, right_t = right
    prime = ED25519_PRIME
    term_a = ((left_y - left_x) * (right_y - right_x)) % prime
    term_b = ((left_y + left_x) * (right_y + right_x)) % prime
    term_c = (2 * left_t * right_t * ED25519_CURVE_D) % prime
    term_d = (2 * left_z * right_z) % prime
    term_e = (term_b - term_a) % prime
    term_f = (term_d - term_c) % prime
    term_g = (term_d + term_c) % prime
    term_h = (term_b + term_a) % prime
    return (
        (term_e * term_f) % prime,
        (term_g * term_h) % prime,
        (term_f * term_g) % prime,
        (term_e * term_h) % prime,
    )


def _scalar_mult(scalar, point):
    accumulator = ED25519_IDENTITY
    addend = point
    remaining = scalar
    while remaining > 0:
        if remaining & 1:
            accumulator = _point_add(accumulator, addend)
        addend = _point_add(addend, addend)
        remaining >>= 1
    return accumulator


def _encode_point(point):
    coord_x, coord_y, coord_z, coord_t = point
    del coord_t
    inv_z = pow(coord_z, -1, ED25519_PRIME)
    affine_x, affine_y = (coord_x * inv_z) % ED25519_PRIME, (coord_y * inv_z) % ED25519_PRIME
    return (affine_y | ((affine_x & 1) << 255)).to_bytes(32, "little")


def _decode_point(encoded):
    if len(encoded) != 32:
        raise ValueError("Ed25519 point must be 32 bytes")
    raw_int = int.from_bytes(encoded, "little")
    sign_bit = raw_int >> 255
    coord_y = raw_int & ((1 << 255) - 1)
    coord_x = _recover_x(coord_y, sign_bit)
    return (coord_x, coord_y, 1, (coord_x * coord_y) % ED25519_PRIME)


def _expand_seed(seed):
    if len(seed) != 32:
        raise ValueError("Ed25519 seed must be 32 bytes")
    expanded = hashlib.sha512(seed).digest()
    clamped = bytearray(expanded[:32])
    clamped[0] &= 248
    clamped[31] &= 127
    clamped[31] |= 64
    secret_scalar = int.from_bytes(clamped, "little")
    return secret_scalar, expanded[32:]


def ed25519_public_key(seed):
    secret_scalar, prefix = _expand_seed(seed)
    del prefix
    return _encode_point(_scalar_mult(secret_scalar, ED25519_BASE))


def ed25519_sign(seed, message):
    secret_scalar, prefix = _expand_seed(seed)
    public_key = _encode_point(_scalar_mult(secret_scalar, ED25519_BASE))
    nonce = int.from_bytes(hashlib.sha512(prefix + message).digest(), "little") % ED25519_ORDER
    commitment = _encode_point(_scalar_mult(nonce, ED25519_BASE))
    challenge = int.from_bytes(hashlib.sha512(commitment + public_key + message).digest(), "little") % ED25519_ORDER
    response_scalar = (nonce + challenge * secret_scalar) % ED25519_ORDER
    return commitment + response_scalar.to_bytes(32, "little")


def ed25519_verify(public_key, message, signature):
    if len(public_key) != 32 or len(signature) != 64:
        return False
    try:
        public_point = _decode_point(public_key)
        commitment_bytes = signature[:32]
        commitment_point = _decode_point(commitment_bytes)
    except ValueError:
        return False
    response_scalar = int.from_bytes(signature[32:], "little")
    if response_scalar >= ED25519_ORDER:
        return False
    challenge = int.from_bytes(hashlib.sha512(commitment_bytes + public_key + message).digest(), "little") % ED25519_ORDER
    left_point = _scalar_mult(response_scalar, ED25519_BASE)
    right_point = _point_add(commitment_point, _scalar_mult(challenge, public_point))
    return _encode_point(left_point) == _encode_point(right_point)

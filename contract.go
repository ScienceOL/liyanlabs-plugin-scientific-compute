// Package scientificcompute owns the standalone device provider's authored resources.
package scientificcompute

import _ "embed"

//go:embed configuration.json
var configuration []byte

//go:embed tools.json
var tools []byte

func Configuration() []byte { return append([]byte(nil), configuration...) }
func Tools() []byte         { return append([]byte(nil), tools...) }

// Command liyanlabs-plugin-scientific-compute connects the selected Runner to Launch.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"

	scientificcompute "github.com/scienceol/liyanlabs-plugin-scientific-compute"
)

const (
	providerID       = "scientific-compute"
	maxBootstrapSize = 64 << 10
)

var (
	errUnavailable      = errors.New("scientific compute provider unavailable")
	configurationDigest = documentDigest(scientificcompute.Configuration())
)

type bootstrapBinding struct {
	Owner          string `json:"owner"`
	DeviceID       string `json:"deviceId"`
	Generation     uint64 `json:"generation"`
	InstallationID string `json:"installationId"`
	CapabilityKey  string `json:"capabilityKey"`
	ReleaseDigest  string `json:"releaseDigest"`
}

type bootstrapDocument struct {
	Protocol                  string            `json:"protocol"`
	Provider                  string            `json:"provider"`
	Binding                   bootstrapBinding  `json:"binding"`
	ConfigurationSchemaDigest string            `json:"configurationSchemaDigest"`
	ConfigurationVersion      uint64            `json:"configurationVersion"`
	Configuration             map[string]string `json:"configuration"`
	LocalDataDirectory        string            `json:"localDataDirectory"`
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if run(ctx, os.Args[1:], os.Stdin, os.Stdout) != nil {
		_, _ = fmt.Fprintln(os.Stderr, "Scientific compute local provider stopped")
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string, input io.Reader, output io.Writer) error {
	if len(args) == 1 && args[0] == "--describe-tools" {
		_, err := output.Write(scientificcompute.Tools())
		return err
	}
	if len(args) != 0 {
		return errUnavailable
	}
	configuredOrigin, err := readBootstrap()
	if err != nil {
		return errUnavailable
	}
	return serve(ctx, input, output, configuredOrigin, nil)
}

func readBootstrap() (string, error) {
	locator := os.Getenv("LIYANLABS_PROVIDER_BOOTSTRAP_FD")
	_ = os.Unsetenv("LIYANLABS_PROVIDER_BOOTSTRAP_FD")
	fd, err := strconv.ParseUint(locator, 10, strconv.IntSize)
	if err != nil || fd < 3 {
		return "", errUnavailable
	}
	pipe := os.NewFile(uintptr(fd), "plugin-bootstrap")
	if pipe == nil {
		return "", errUnavailable
	}
	defer pipe.Close()
	raw, err := io.ReadAll(io.LimitReader(pipe, maxBootstrapSize+1))
	defer clear(raw)
	if err != nil {
		return "", errUnavailable
	}
	return decodeBootstrap(raw)
}

func decodeBootstrap(raw []byte) (string, error) {
	var input bootstrapDocument
	if len(raw) > maxBootstrapSize || bytes.ContainsRune(raw, '\n') || decodeClosed(raw, &input) != nil {
		return "", errUnavailable
	}
	binding := input.Binding
	if input.Protocol != "plugin-provider-bootstrap/2" || input.Provider != providerID ||
		binding.Owner == "" || binding.DeviceID == "" || binding.Generation == 0 ||
		binding.InstallationID == "" || binding.CapabilityKey != providerID || !digestPattern.MatchString(binding.ReleaseDigest) ||
		input.ConfigurationVersion == 0 || configurationDigest == "" || input.ConfigurationSchemaDigest != configurationDigest ||
		!filepath.IsAbs(input.LocalDataDirectory) || filepath.Clean(input.LocalDataDirectory) != input.LocalDataDirectory {
		return "", errUnavailable
	}
	origin := input.Configuration["backend_url"]
	if len(input.Configuration) != 1 || !canonicalHTTPSOrigin(origin) {
		return "", errUnavailable
	}
	return origin, nil
}

func documentDigest(raw []byte) string {
	var decoded any
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if decoder.Decode(&decoded) != nil {
		return ""
	}
	canonical, err := json.Marshal(decoded)
	if err != nil {
		return ""
	}
	hash := sha256.Sum256(canonical)
	return hex.EncodeToString(hash[:])
}

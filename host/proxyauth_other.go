//go:build !windows

package main

// platformAuth is nil off Windows: there is no logged-on Windows session to
// sign in with, so a proxy that answers 407 is reported, not satisfied.
var platformAuth authFactory

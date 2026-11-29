//go:build windows

package main

import (
	"errors"

	"github.com/alexbrainman/sspi"
	"github.com/alexbrainman/sspi/negotiate"
	"github.com/alexbrainman/sspi/ntlm"
)

// platformAuth signs in to the site proxy as the logged-on Windows user
// through SSPI, the same mechanism the browser and SIX use. No password is
// read, stored, or typed: SSPI uses the session's existing Kerberos ticket
// or NTLM credentials.
var platformAuth authFactory = func(scheme, proxyHost string) (proxyAuthenticator, error) {
	switch scheme {
	case "Negotiate":
		cred, err := negotiate.AcquireCurrentUserCredentials()
		if err != nil {
			return nil, err
		}
		// Kerberos finds the proxy by its service principal name.
		return &negotiateAuth{cred: cred, spn: "HTTP/" + proxyHost}, nil
	case "NTLM":
		cred, err := ntlm.AcquireCurrentUserCredentials()
		if err != nil {
			return nil, err
		}
		return &ntlmAuth{cred: cred}, nil
	}
	return nil, errors.New("unsupported scheme " + scheme)
}

type negotiateAuth struct {
	cred *sspi.Credentials
	spn  string
	ctx  *negotiate.ClientContext
}

func (a *negotiateAuth) Step(challenge []byte) ([]byte, error) {
	if a.ctx == nil {
		ctx, tok, err := negotiate.NewClientContext(a.cred, a.spn)
		if err != nil {
			return nil, err
		}
		a.ctx = ctx
		return tok, nil
	}
	_, tok, err := a.ctx.Update(challenge)
	return tok, err
}

func (a *negotiateAuth) Close() {
	if a.ctx != nil {
		a.ctx.Release()
	}
	a.cred.Release()
}

type ntlmAuth struct {
	cred *sspi.Credentials
	ctx  *ntlm.ClientContext
}

func (a *ntlmAuth) Step(challenge []byte) ([]byte, error) {
	if a.ctx == nil {
		ctx, tok, err := ntlm.NewClientContext(a.cred)
		if err != nil {
			return nil, err
		}
		a.ctx = ctx
		return tok, nil
	}
	return a.ctx.Update(challenge)
}

func (a *ntlmAuth) Close() {
	if a.ctx != nil {
		a.ctx.Release()
	}
	a.cred.Release()
}

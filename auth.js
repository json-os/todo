// auth.js - Multi-mode authentication (demo + Solid OIDC)
import { Session } from 'https://esm.sh/gh/JavaScriptSolidServer/solid-oidc/solid-oidc.js';

class SolidAuth {
  constructor() {
    this.session = null;
    this.solidSession = null; // Solid Session object
  }

  async login(method = 'demo', issuer = null) {
    switch(method) {
      case 'demo':
        return await this.loginDemo();
      case 'solid':
        return await this.loginSolid(issuer);
      default:
        throw new Error(`Unknown auth method: ${method}`);
    }
  }

  async loginDemo() {
    // Demo mode for development (uses localStorage)
    this.session = {
      webId: 'https://demo.pod/profile#me',
      method: 'demo'
    };
    localStorage.setItem('session', JSON.stringify(this.session));
    return this.session;
  }

  async loginSolid(issuer = null) {
    // Solid OIDC authentication
    try {
      // If no issuer provided, use default
      let oidcIssuer = issuer || 'https://solidweb.org';

      // Normalize URL: ensure protocol is present
      if (oidcIssuer && !oidcIssuer.match(/^https?:\/\//)) {
        oidcIssuer = `https://${oidcIssuer}`;
      }

      // Create new Session if not exists
      if (!this.solidSession) {
        this.solidSession = new Session({
          onStateChange: (e) => {
            // Handle session state changes
            if (e.detail.isActive) {
              console.log('Solid session active');
            }
          }
        });
      }

      // Trigger OIDC login flow (will redirect)
      // API: session.login(issuer, redirectUrl)
      await this.solidSession.login(oidcIssuer, window.location.href);

      // Note: The page will redirect, so code below won't execute
      // The session will be established after redirect via handleRedirect()

    } catch (err) {
      console.error('Solid login failed:', err);
      throw err;
    }
  }

  async handleRedirect() {
    // Handle OAuth redirect after login
    try {
      // Create session if not exists
      if (!this.solidSession) {
        this.solidSession = new Session();
      }

      // Handle the redirect (no parameters needed)
      await this.solidSession.handleRedirectFromLogin();

      // Try to restore session to get webId
      try {
        await this.solidSession.restore();
      } catch (err) {
        console.warn('Session restore warning:', err);
      }

      // Get webId from session (stored in _webId, accessed via getter)
      const webId = this.solidSession.webId;

      if (webId) {
        this.session = {
          webId: webId,
          method: 'solid'
        };
        localStorage.setItem('session', JSON.stringify(this.session));

        // Clean URL parameters
        window.history.replaceState({}, '', window.location.pathname);

        console.log('✅ Logged in as:', webId);
        console.log('📋 Copy this EXACT WebID for your ACL:', `"${webId}"`);
        return this.session;
      }
    } catch (err) {
      console.error('Error handling redirect:', err);
    }
    return null;
  }

  async logout() {
    if (this.session?.method === 'solid' && this.solidSession) {
      try {
        await this.solidSession.logout();
      } catch (err) {
        console.error('Solid logout error:', err);
      }
    }

    this.session = null;
    this.solidSession = null;
    localStorage.removeItem('session');
  }

  getSession() {
    // Try to restore from localStorage
    if (!this.session) {
      const stored = localStorage.getItem('session');
      if (stored) {
        this.session = JSON.parse(stored);

        // Restore Solid session for authenticated requests
        if (this.session.method === 'solid' && !this.solidSession) {
          this.solidSession = new Session();
        }
      }
    }
    return this.session;
  }

  isAuthenticated() {
    return this.getSession() !== null;
  }

  // Get the appropriate fetch function based on auth method
  getFetch() {
    if (this.session?.method === 'solid' && this.solidSession) {
      // Use authFetch for authenticated requests
      return this.solidSession.authFetch.bind(this.solidSession);
    }
    return fetch; // Default fetch for demo mode
  }
}

export default new SolidAuth();

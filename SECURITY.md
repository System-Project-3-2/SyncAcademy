# Security

## Report a vulnerability

Please **don't open a public issue**. Use [Report a vulnerability](https://github.com/System-Project-3-2/SyncAcademy/security/advisories/new) on GitHub, which only the maintainers can read. Say which version or commit you used, how to repeat the problem, and what an attacker could do.

If that page is not available to you, open an issue that only asks for a private contact, without any details.

This is a small academic project. We try to answer within two weeks, but can't promise a time for a fix. We will name you in the changelog if you like.

Test only on your own installation, never on somebody else's or with data of real people.

## Supported versions

Fixes go into `main` and the newest release.

## Known limits

- The [Docker set-up](docs/INSTALL.md#with-docker) is for trying the system on your own computer. Its default secret and the demo passwords are public. See [On a public server](docs/INSTALL.md#on-a-public-server) before you open it to others.
- Text in uploaded files or web pages can mislead the language model. It is marked as data in the prompt, which reduces the risk but doesn't remove it.
- The login is kept in the browser's local storage, and stays valid until it expires, even after signing out.
- Some dependencies have open findings that need a larger upgrade. `npm audit --omit=dev` lists them.
- No outside expert has tested the security.

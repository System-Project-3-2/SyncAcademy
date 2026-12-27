# Contributing

Bug reports, questions, corrections of the documentation and new methods are all welcome.

## Report a problem or suggest something

[Open an issue](https://github.com/System-Project-3-2/SyncAcademy/issues). For a bug, say what you did, what you expected and what happened, with your operating system, the version of Node.js or Docker, and the messages in the terminal. Remove passwords, keys and personal data first.

Security problems go [here](SECURITY.md) instead, not into an issue.

## Change something

1. For a larger change, open an issue first, so nobody works in vain.
2. Fork the repository and make a branch from `main`.
3. [Set it up without Docker](docs/INSTALL.md#without-docker), and see the [developer guide](docs/DEVELOPER.md) for the structure.
4. Add a test that fails without your change.
5. Run `npm run lint` and `npm test` in the main folder. The API tests need to know [where MongoDB is](docs/DEVELOPER.md#tests).
6. Update the documentation if you change a setting, a command, the API or how something works.
7. Open a pull request against `main`. Say what changes and why, and how you checked it. The automated checks must pass.

## What to keep in mind

- **Changes to search, mastery or recommendations** can change published results. Run the [evaluations](docs/RESEARCH.md#repeat-the-evaluations) again, and commit the new tables with an explanation.
- **Never commit** `.env` files, keys, or data about real people.
- Material you add must be your own or have a licence that allows it. Name the source.
- By contributing, you agree that your work is published under the [MIT licence](Licence.txt).

Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

# Security policy

TakumiWeb runs the website, the Takumi accounts and the API that Takumi Launcher, Takumi Gate and Takumi Skins use.
Reports about any of them are welcome.

## Reporting a vulnerability

**Do not open a public issue or pull request for a security problem.** Report it privately:

1. **GitHub (preferred):** *Security → Report a vulnerability* in this repository.
2. **E-mail:** the contact address in the footer of the website.

Please include what is affected, the steps to reproduce it and what an attacker could do with it. You will get an
answer within 7 days. Once a fix is deployed you can publish your findings; tell us if you want to be credited.

## Scope

In scope: this repository and the production website, including `/api/*`.

Please do **not**:

- access, change or delete other users' data: use your own accounts;
- run denial-of-service tests, automated scans that send large amounts of traffic, or brute-force sign-in;
- use social engineering or test the hosting provider's infrastructure.

## Supported versions

Only the version deployed in production (the `main` branch) gets fixes.

<div align="center">
    <h1><b>Docmost</b></h1>
    <p>
        Open-source collaborative wiki and documentation software.
        <br />
        <a href="https://docmost.com"><strong>Website</strong></a> | 
        <a href="https://docmost.com/docs"><strong>Documentation</strong></a> |
        <a href="https://twitter.com/DocmostHQ"><strong>Twitter / X</strong></a>
    </p>
</div>
<br />

> **Modified copy.** This is an unofficial, modified version of [Docmost](https://github.com/docmost/docmost).
> It is not affiliated with or endorsed by Docmost, Inc. The changes are recorded in the git history.

<p align="center">
<img alt="editor" src="https://docmost.com/screenshots/editor.png" width="70%">
</p>

## Getting started

To get started with Docmost, please refer to our [documentation](https://docmost.com/docs) or try our [cloud version](https://docmost.com/pricing) .

## Features

- Real-time collaboration
- Bases with table, kanban, calendar and timeline views (paid)
- Integrations with GitHub, GitLab, Jira, Azure DevOps, Linear, Figma and Microsoft 365 (paid)
- Spaces
- Permissions management
- Groups
- Nested pages with drag-and-drop
- Tables (resizable columns, merged cells, header rows and cell colors)
- Diagrams (Draw.io, Excalidraw and Mermaid)
- Math equations (KaTeX)
- Callouts and toggle blocks
- Synced blocks
- Page labels
- Comments with resolvable threads
- Page history
- Public sharing
- Search
- File attachments
- Embeds (Airtable, Loom, Miro and more)
- Import and export (Markdown, HTML, ZIP and Notion import)
- Print to PDF
- @mentions for people and pages
- Markdown and keyboard shortcuts
- Dark mode
- Default viewing or editing mode for pages
- Per-page title alignment (left, center, right)
- REST API with API keys (own implementation, see [docs/api.md](docs/api.md))
- Translations (12+ languages)

### Paid editions

- Bases (table, kanban, calendar and timeline views)
- Integrations (GitHub, GitLab, Jira, Azure DevOps, Linear, Figma and Microsoft 365)
- SSO (SAML 2.0 and OIDC)
- LDAP
- SCIM provisioning
- MFA (TOTP)
- AI (chat, writing assistant, AI answers and MCP), with cloud or local models
- Full-text search in PDF and DOCX attachments
- Confluence, DOCX and PDF import
- Templates
- Page-level permissions
- Page verification and approval
- Public sharing and export controls per workspace or space

### Screenshots

<p align="center">
<img alt="home" src="https://docmost.com/screenshots/home.png" width="70%">
    
#### Bases
<img alt="base" src="https://docmost.com/screenshots/base_table.png" width="70%">
    
#### Timeline
<img alt="timeline" src="https://docmost.com/screenshots/features/timeline.png" width="70%">
    
#### Kanban
<img alt="kanban" src="https://docmost.com/screenshots/base_kanban.png" width="70%">
    
#### Calendar
<img alt="calendar" src="https://github.com/user-attachments/assets/a08d23e0-fea6-418d-ba21-69648f3ee95b" width="70%">
</p>

### License
Docmost core is licensed under the open-source AGPL 3.0 license.  

All files in the following directories are licensed under the Docmost Enterprise license defined in `packages/ee/LICENSE`.
  - apps/server/src/ee
  - packages/ee

In this copy the two directories above hold no code. The enterprise client code of the original
(`apps/client/src/ee`) and its `packages/base-formula` package have been removed, and the
licence checks in the server are unchanged.

The REST API is a paid feature upstream. It is not taken from those directories here: this fork
has its own API-key implementation (`apps/server/src/core/api-key`), described in
[docs/api.md](docs/api.md).

### Contributing

See the [development documentation](https://docmost.com/docs/self-hosting/development)

## Thanks
Special thanks to;

<img width="100" alt="Crowdin" src="https://github.com/user-attachments/assets/a6c3d352-e41b-448d-b6cd-3fbca3109f07" />

[Crowdin](https://crowdin.com/) for providing access to their localization platform.


<img width="48" alt="Algolia-mark-square-white" src="https://github.com/user-attachments/assets/6ccad04a-9589-4965-b6a1-d5cb1f4f9e94" />

[Algolia](https://www.algolia.com/) for providing full-text search to the docs.


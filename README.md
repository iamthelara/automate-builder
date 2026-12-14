# Automate Builder — Windows compatibility tooling

This repository contains compatibility patches, restore instructions, and Windows-specific test notes for the upstream **LlamaLab AutomateWebBuilder** project.

> **Not the original AutomateWebBuilder repository.** Original project and credit: [SMUsamaShah/AutomateWebBuilder](https://github.com/SMUsamaShah/AutomateWebBuilder). This repository only maintains the local Windows compatibility layer.

## Contents

- [Windows compatibility instructions](docs/WINDOWS-DEVELOPMENT.md)
- [Windows compatibility patch](patches/automatewebbuilder-windows-compatibility.patch)
- [Restore and test instructions](BUILDING.md)

## SmartOrganizer is separate

All SmartOrganizer-specific source patches, launchers, development history, and FLO releases now live in **[iamthelara/smartorganizer-automate](https://github.com/iamthelara/smartorganizer-automate)**.

Previous SmartOrganizer source history was migrated **byte-for-byte** to [source-archive](https://github.com/iamthelara/smartorganizer-automate/tree/main/source-archive) before being removed from the latest tree here. Historical git commits remain accessible.

## Naming

The repository owner's intended name is `automate-builder` (formerly `smartorganizer-flo-builder`). The repository slug needs to be renamed in GitHub **Settings → General → Repository name**; repository code writes cannot change the slug.

Public availability does not grant reuse rights unless an appropriate license applies.

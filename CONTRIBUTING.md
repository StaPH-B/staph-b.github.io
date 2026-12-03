# Contributing to StaPH-B Nexus

Thanks for helping grow the Nexus! This guide covers the most common contribution: **adding a pipeline or tool** to the *Pipelines and Tools* list.

## Adding a pipeline

Each pipeline is one row in [`sources/pipelines.csv`](sources/pipelines.csv). You only need the URL. A daily workflow visits each URL and fills in the description, language, owner and topics for the site.

### 1. Check it isn't already listed

Search `sources/pipelines.csv` for the repository URL or name.

### 2. Add a row

Add one line to the **end** of `sources/pipelines.csv`:

```csv
url,name,description,language,ownership,keywords
https://github.com/your-org/your-pipeline,Your Pipeline,,,Your Public Health Laboratory,"Bacterial, Genome Assembly, AMR"
```

| Column | Required? | What to put |
| --- | --- | --- |
| `url` | **Yes** | Link to the pipeline. For GitHub, use the repository's main page, like `https://github.com/org/repo`, not a file or branch link. |
| `name` | Recommended | Display name, with its usual capitalization (e.g. `PHoeNIx`). Leave it blank to use the README's title or the repository name. |
| `description` | Optional | Leave it blank to use the GitHub repository's description. Only fill it in if that description is missing or unclear. |
| `language` | Optional | Leave it blank to use GitHub's detected language (e.g. `Nextflow`, `Python`). |
| `ownership` | Recommended | The organization that maintains it, spelled out (e.g. `Utah Public Health Laboratory`, not `UPHL-BioNGS`). |
| `keywords` | Recommended | Comma-separated search terms: organisms, methods, data types (e.g. `"SARS-CoV-2, Amplicon, Wastewater"`). GitHub topics get added to these automatically. |

CSV rules:

- Wrap a value in double quotes if it contains a comma, like the `keywords` column above.
- Use `""` for a quote character inside a quoted value.
- Keep the empty commas for columns you skip, so every row has 6 columns.
- **Don't edit `content/pipelines/piplines.csv`.** It's generated from `sources/pipelines.csv` and your changes would be overwritten.

### 3. Open a pull request

**Option A: in the browser (no git needed)**

1. Open [`sources/pipelines.csv` on GitHub](https://github.com/StaPH-B/staphb-rework/blob/main/sources/pipelines.csv).
2. Click the pencil icon (**Edit this file**). If you don't have write access, GitHub will offer to fork the repository for you.
3. Add your row at the bottom.
4. Click **Commit changes…**, choose **Create a new branch for this commit and start a pull request**, and name the branch something like `add-pipeline-your-pipeline`.
5. Click **Propose changes**, fill in the pull request checklist, and submit.

**Option B: with git**

```bash
git clone https://github.com/StaPH-B/staphb-rework.git   # or your fork
cd staphb-rework
git checkout -b add-pipeline-your-pipeline

# edit sources/pipelines.csv

# optional: preview what the scraper will produce
GITHUB_TOKEN=$(gh auth token) node scripts/update-pipelines.mjs
git diff content/pipelines/piplines.csv
git checkout content/pipelines/piplines.csv   # don't include the generated file in your PR

git add sources/pipelines.csv
git commit -m "Add Your Pipeline to Nexus pipelines"
git push -u origin add-pipeline-your-pipeline
```

Then open a pull request against `main` on GitHub.

### 4. After it's merged

The **Update Nexus data** workflow runs daily. It scrapes your new row, regenerates the pipelines list and redeploys the site, so your pipeline should appear in the Nexus within a day. A maintainer can also run it right away from the repository's **Actions** tab.

## What makes a good addition

- It's useful for public health bioinformatics work.
- The repository is public and has a README explaining what it does and how to run it.
- It's actively maintained, or at least still works.

## Trainings and containers

Those lists are generated automatically and aren't edited through pull requests:

- **Trainings** come from the APHL AMD Trainings Directory on Airtable.
- **Containers** come from [StaPH-B/docker-builds](https://github.com/StaPH-B/docker-builds). To add a container, contribute it there.

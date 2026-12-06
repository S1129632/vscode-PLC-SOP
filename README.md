# PLC SOP Generator

A browser-based draft SOP form and live preview following the section structure of the supplied company SOP template.
The template's controlled-copy wording and safety reminder are reproduced as fixed content; the former example's USB procedure content and named personnel are not carried over.
The supplied Severn Trent logo and blue/green brand accents appear in both the webpage header and SOP preview/print layout. SOP document text remains black, matching the example company template.
The SOP preview uses the template's table-based title, Purpose/Who, Must Have, Summary Must Do’s, governance, revision history, and controlled-copy layout rather than application-style cards.
The document header and repeatable print footer follow the supplied template's logo and footer fields; the example's “OFFICIAL SENSITIVE” marking is omitted pending authorised classification.
AI assistance remains unavailable because no Azure AI service is configured. The **Review draft** action runs local deterministic checks for missing information and a limited set of curated source-scope, revision, and go-online safeguards. The app does not load or search the PDFs at runtime; these checks are not a complete source comparison and cannot validate site-specific procedures. Findings are separate from the SOP content and require engineer review.

## Run locally

Open `index.html` in a current desktop browser. No package installation or server is required.

## Use

1. Complete the required document fields: SOP title, author, revision number, and date. The form has no dedicated PLC family/model fields, so state the exact scope in the purpose or procedure and cite the applicable model-specific manual.
2. Select **Load ControlLogix 5570/5560 Ethernet example** for an illustrative, non-operational draft. It replaces current form values; review every field and adapt it to the actual controller, software version, site controls, and approved work instructions.
3. Enter procedure text and other document information.
4. Select **Review draft** to see local checks. After the first review, findings update as the form changes.
5. Select **Generate SOP preview**. The preview updates as the form changes.
6. Select **Export Word (.docx)** to download an editable Word document with boxed sections and repeating template header/footer. Review its pagination in Word before approval.
7. Select **Export / Print PDF** and choose the browser's **Save as PDF** destination.

The form preserves entered text and does not create procedure steps or technical specifications. The illustrative example is limited to ControlLogix 5570/5560; the Ethernet connection method alone does not make it applicable to other PLC families. The Word export is an editable Office Open XML document; its boxed tables and repeating header/footer use Word's pagination. Review page breaks and content in Word before approval. Browser print layout is used for PDF export; the SOP header and footer repeat on each page, with page numbering in the print margin. Disable browser-generated print headers and footers to avoid duplicates, then review the PDF for page breaks and content before approval.

## Current limitation

The rule checks are a limited, curated review aid, not AI and not live PDF comparison. They can miss errors, and may produce findings that do not apply; every finding and the final procedure require engineer and company review. The supplied `1756-UM001Q-EN-P` covers ControlLogix 5570/5560; `1756-RM094N-EN-P` covers Logix 5000 design considerations across applicable controller families. `ENET-UM001` states it has been replaced by the supplied `ENET-UM006C-EN-P`. The supplied `1756-PM001` is a one-page Common Procedures manual list that points to `1756-PM019` for Import/Export, while the actual supplied Import/Export manual is `1756-RM014D-EN-P`. `NIST.SP.800-82r3.pdf` provides OT cyber-security guidance. Studio 5000 Logix Designer Online Help is a web-based Rockwell resource and is not downloaded into this workspace. The example input is scoped to the documented ControlLogix 5570/5560 manual and is not a validated work instruction; other controllers, software versions, and site requirements need their own approved procedure.

# vscode-PLC-SOP

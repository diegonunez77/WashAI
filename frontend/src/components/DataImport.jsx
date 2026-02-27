import { useState, useEffect, useRef } from "react";
import { dataImport } from "../api";

/**
 * Data Import — migrate customer data from existing CRMs.
 *
 * Three-step flow:
 *   1. Select CRM source + upload CSV
 *   2. Preview parsed data with validation results
 *   3. Confirm and import
 *
 * Supports: Mobile Tech RX, Urable, Jobber, Housecall Pro, Square, Generic CSV.
 * Zero AI cost — pure parsing and DB writes.
 */

export default function DataImport() {
  const [crmOptions, setCrmOptions] = useState([]);
  const [selectedCrm, setSelectedCrm] = useState("generic");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState(null);
  const [step, setStep] = useState(1);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const fileInputRef = useRef(null);

  useEffect(() => {
    dataImport.crmOptions().then((res) => setCrmOptions(res.crm_options || [])).catch(() => {});
  }, []);

  const handleFileSelect = (e) => {
    const f = e.target.files[0];
    if (f) {
      setFile(f);
      setPreview(null);
      setImportResult(null);
      setError(null);
    }
  };

  const handlePreview = async () => {
    if (!file) return;
    setError(null);
    try {
      const result = await dataImport.preview(file, selectedCrm);
      setPreview(result);
      setStep(2);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleImport = async () => {
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      const result = await dataImport.commit(file, selectedCrm, skipDuplicates);
      setImportResult(result);
      setStep(3);
    } catch (e) {
      setError(e.message);
    } finally {
      setImporting(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setPreview(null);
    setImportResult(null);
    setError(null);
    setStep(1);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Import Data</h2>
          <p className="page-subtitle">
            Migrate customers from your existing CRM — supports Mobile Tech RX,
            Urable, Jobber, Housecall Pro, Square, and generic CSV
          </p>
        </div>
      </div>

      {/* Step indicator */}
      <div style={{ display: "flex", gap: 4, marginBottom: 24 }}>
        {["Select & Upload", "Preview & Validate", "Import Complete"].map((label, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              padding: "8px 12px",
              fontSize: 11,
              textAlign: "center",
              letterSpacing: 1,
              textTransform: "uppercase",
              border: `1px solid ${step > i ? "var(--accent)" : "var(--border)"}`,
              background: step > i ? "rgba(255, 77, 28, 0.08)" : "transparent",
              color: step > i ? "var(--accent)" : step === i + 1 ? "var(--text-primary)" : "var(--text-dim)",
            }}
          >
            {i + 1}. {label}
          </div>
        ))}
      </div>

      {error && (
        <div style={{
          padding: "12px 16px",
          marginBottom: 16,
          border: "1px solid #FF3333",
          background: "rgba(255, 51, 51, 0.08)",
          color: "#FF3333",
          fontSize: 12,
        }}>
          {error}
        </div>
      )}

      {/* Step 1: Select CRM + Upload */}
      {step === 1 && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginBottom: 24 }}>
            {/* CRM Source */}
            <div>
              <label className="form-label">Source CRM</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {crmOptions.map((crm) => (
                  <button
                    key={crm.id}
                    className={`btn ${selectedCrm === crm.id ? "btn-primary" : ""}`}
                    onClick={() => setSelectedCrm(crm.id)}
                    style={{ textAlign: "left", justifyContent: "flex-start", padding: "10px 14px" }}
                  >
                    <div>
                      <div style={{ fontSize: 12, fontWeight: selectedCrm === crm.id ? 600 : 400 }}>
                        {crm.label}
                      </div>
                      <div style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 2 }}>
                        {crm.description}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* File Upload */}
            <div>
              <label className="form-label">CSV File</label>
              <div
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: `2px dashed ${file ? "var(--accent)" : "var(--border)"}`,
                  padding: 40,
                  textAlign: "center",
                  cursor: "pointer",
                  background: file ? "rgba(255, 77, 28, 0.04)" : "transparent",
                  transition: "all 0.2s",
                }}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = "var(--accent)"; }}
                onDragLeave={(e) => { e.currentTarget.style.borderColor = file ? "var(--accent)" : "var(--border)"; }}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f) { setFile(f); setPreview(null); setImportResult(null); }
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileSelect}
                  style={{ display: "none" }}
                />
                {file ? (
                  <div>
                    <div style={{ fontSize: 14, color: "var(--accent)", marginBottom: 4 }}>{file.name}</div>
                    <div style={{ fontSize: 11, color: "var(--text-dim)" }}>
                      {(file.size / 1024).toFixed(1)} KB — click to change
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: 24, marginBottom: 8 }}>CSV</div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      Drop a CSV file here or click to browse
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 8 }}>
                      Export your customer list from {crmOptions.find((c) => c.id === selectedCrm)?.label || "your CRM"} as CSV
                    </div>
                  </div>
                )}
              </div>

              {/* How-to tip */}
              <div style={{
                marginTop: 16,
                padding: "12px 16px",
                border: "1px solid var(--border)",
                fontSize: 11,
                color: "var(--text-secondary)",
                lineHeight: 1.6,
              }}>
                <strong style={{ color: "var(--text-primary)" }}>How to export:</strong>
                <br />
                {selectedCrm === "mobile_tech_rx" && "In Mobile Tech RX, go to Customers → Export → CSV. Include vehicle info if available."}
                {selectedCrm === "urable" && "In Urable, go to Clients → Export All → Download CSV."}
                {selectedCrm === "jobber" && "In Jobber, go to Reports → Client List → Export CSV."}
                {selectedCrm === "housecall_pro" && "In Housecall Pro, go to Customers → Export → CSV Download."}
                {selectedCrm === "square" && "In Square Dashboard, go to Customers → Export → Download CSV."}
                {selectedCrm === "generic" && "Export your customer list as a CSV with columns like Name, Phone, Email, Address. We'll auto-detect the fields."}
              </div>
            </div>
          </div>

          <button
            className="btn btn-primary"
            onClick={handlePreview}
            disabled={!file}
            style={{ marginTop: 8 }}
          >
            Preview Import
          </button>
        </div>
      )}

      {/* Step 2: Preview */}
      {step === 2 && preview && (
        <div>
          {/* Stats bar */}
          <div style={{ display: "flex", gap: 16, marginBottom: 20, flexWrap: "wrap" }}>
            <StatBadge label="Total Rows" value={preview.total_rows} color="var(--text-primary)" />
            <StatBadge label="Ready to Import" value={preview.valid_count} color="var(--green)" />
            <StatBadge label="Duplicates" value={preview.duplicate_count} color="var(--yellow)" />
            <StatBadge label="Errors" value={preview.error_count} color="#FF3333" />
            {preview.unmapped_columns?.length > 0 && (
              <StatBadge label="Unmapped Columns" value={preview.unmapped_columns.length} color="var(--text-dim)" />
            )}
          </div>

          {/* Column mapping */}
          {preview.column_mapping && Object.keys(preview.column_mapping).length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <h4 style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: "var(--text-dim)", marginBottom: 8 }}>
                Column Mapping
              </h4>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {Object.entries(preview.column_mapping).map(([csv, washai]) => (
                  <span key={csv} style={{
                    padding: "4px 8px",
                    border: "1px solid var(--border)",
                    fontSize: 10,
                    color: "var(--text-secondary)",
                  }}>
                    {csv} → <strong style={{ color: "var(--accent)" }}>{washai}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Warnings */}
          {preview.warnings?.length > 0 && (
            <div style={{ marginBottom: 16, padding: "12px 16px", border: "1px solid var(--yellow)", fontSize: 11, color: "var(--yellow)", maxHeight: 150, overflowY: "auto" }}>
              <strong>Warnings:</strong>
              {preview.warnings.map((w, i) => (
                <div key={i} style={{ marginTop: 4 }}>{w}</div>
              ))}
            </div>
          )}

          {/* Duplicates */}
          {preview.duplicates?.length > 0 && (
            <div style={{ marginBottom: 16, padding: "12px 16px", border: "1px solid var(--yellow)", fontSize: 11 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <strong style={{ color: "var(--yellow)" }}>
                  {preview.duplicate_count} duplicate(s) found in existing database
                </strong>
                <label style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--text-secondary)", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                  />
                  Skip duplicates
                </label>
              </div>
              {preview.duplicates.slice(0, 5).map((d, i) => (
                <div key={i} style={{ color: "var(--text-dim)", marginTop: 2 }}>
                  Row {d.index + 2}: {d.reason}
                </div>
              ))}
              {preview.duplicates.length > 5 && (
                <div style={{ color: "var(--text-dim)", marginTop: 4 }}>
                  ...and {preview.duplicates.length - 5} more
                </div>
              )}
            </div>
          )}

          {/* Preview table */}
          <div style={{ overflowX: "auto", marginBottom: 20 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)" }}>
                  <th style={thStyle}>#</th>
                  <th style={thStyle}>Name</th>
                  <th style={thStyle}>Phone</th>
                  <th style={thStyle}>Email</th>
                  <th style={thStyle}>City</th>
                  <th style={thStyle}>Vehicle</th>
                  <th style={thStyle}>Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.customers.slice(0, 50).map((c, i) => {
                  const vehicle = preview.vehicles.find((v) => v._customer_index === i);
                  const isDup = c._is_duplicate;
                  const hasError = preview.errors?.some((e) => e.index === i);

                  return (
                    <tr
                      key={i}
                      style={{
                        borderBottom: "1px solid var(--border)",
                        opacity: isDup && skipDuplicates ? 0.4 : 1,
                        background: hasError ? "rgba(255, 51, 51, 0.04)" : isDup ? "rgba(255, 193, 7, 0.04)" : "transparent",
                      }}
                    >
                      <td style={tdStyle}>{i + 1}</td>
                      <td style={tdStyle}>{c.first_name} {c.last_name}</td>
                      <td style={tdStyle}>{c.phone || "—"}</td>
                      <td style={tdStyle}>{c.email || "—"}</td>
                      <td style={tdStyle}>{c.city || "—"}</td>
                      <td style={tdStyle}>
                        {vehicle ? `${vehicle.year || ""} ${vehicle.make || ""} ${vehicle.model || ""}`.trim() || "—" : "—"}
                      </td>
                      <td style={tdStyle}>
                        {hasError ? (
                          <span style={{ color: "#FF3333" }}>error</span>
                        ) : isDup ? (
                          <span style={{ color: "var(--yellow)" }}>duplicate</span>
                        ) : (
                          <span style={{ color: "var(--green)" }}>ready</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {preview.customers.length > 50 && (
              <div style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 8, textAlign: "center" }}>
                Showing 50 of {preview.customers.length} rows
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" onClick={handleReset}>Back</button>
            <button
              className="btn btn-primary"
              onClick={handleImport}
              disabled={importing || preview.valid_count === 0}
            >
              {importing ? "Importing..." : `Import ${skipDuplicates ? preview.valid_count : preview.total_rows - preview.error_count} Customers`}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Results */}
      {step === 3 && importResult && (
        <div>
          <div style={{
            padding: 32,
            border: "1px solid var(--green)",
            background: "rgba(39, 174, 96, 0.06)",
            textAlign: "center",
            marginBottom: 24,
          }}>
            <div style={{ fontSize: 32, marginBottom: 8, color: "var(--green)" }}>
              {importResult.imported_customers}
            </div>
            <div style={{ fontSize: 14, color: "var(--text-primary)", marginBottom: 4 }}>
              Customers Imported
            </div>
            {importResult.imported_vehicles > 0 && (
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                + {importResult.imported_vehicles} vehicles
              </div>
            )}
            {importResult.skipped > 0 && (
              <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 8 }}>
                {importResult.skipped} skipped (duplicates or errors)
              </div>
            )}
          </div>

          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 20, lineHeight: 1.6 }}>
            All imported customers now have memory files generated for the OpenClaw agent.
            You can view them on the Customers page or ask the agent about them.
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primary" onClick={handleReset}>
              Import More
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatBadge({ label, value, color }) {
  return (
    <div style={{ textAlign: "center", padding: "8px 16px", border: "1px solid var(--border)" }}>
      <div style={{ fontSize: 20, fontWeight: 600, color }}>{value}</div>
      <div style={{ fontSize: 9, letterSpacing: 1, textTransform: "uppercase", color: "var(--text-dim)" }}>
        {label}
      </div>
    </div>
  );
}

const thStyle = {
  textAlign: "left",
  padding: "8px 12px",
  fontSize: 9,
  letterSpacing: 1,
  textTransform: "uppercase",
  color: "var(--text-dim)",
};

const tdStyle = {
  padding: "8px 12px",
  color: "var(--text-secondary)",
};

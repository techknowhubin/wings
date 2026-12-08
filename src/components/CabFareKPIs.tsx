import React from 'react';
import './CabFareKPIs.css';

const CabFareKPIs: React.FC<{ split?: boolean }> = ({ split = false }) => {
  return (
    <div className="kpi-wrapper my-6">
      <div className={`kpi-grid ${split ? "kpi-grid-split" : ""}`}>
        {/* Card 1: Per KM Rate */}
        <div className="kpi-card dark">
          <div className="kpi-label">Affordable Rate card</div>
          <div className="dual-row">
            <div className="dual-item">
              <div className="d-label">Sedan</div>
              <div className="d-val">
                ₹12<span className="d-unit">/km</span>
              </div>
            </div>
            <div className="dual-item">
              <div className="d-label">MUV</div>
              <div className="d-val">
                ₹16<span className="d-unit">/km</span>
              </div>
            </div>
            <div className="dual-item">
              <div className="d-label">SUV</div>
              <div className="d-val">
                ₹22<span className="d-unit">/km</span>
              </div>
            </div>
          </div>
          <span className="kpi-tag green">✓ Fixed · No surge</span>
        </div>

        {/* Card 2: Toll */}
        <div className="kpi-card">
          <div className="kpi-label">Toll charges</div>
          <div className="kpi-value">Not included</div>
          <div className="kpi-sub">Paid at plaza </div>
          <span className="kpi-tag amber">₹150–₹580 est. by route</span>
        </div>

        {/* Card 3: Buffer */}
        <div className="kpi-card lime-card">
          <div className="kpi-label">Buffer included</div>
          <div className="kpi-value">+25 to +100 km</div>
          <div className="kpi-sub">Pre-added to fare · covers detours & city drop variance</div>
          <span className="kpi-tag teal">✓ No mid-trip disputes</span>
        </div>

        {/* Card 4: Overage */}
        <div className="kpi-card">
          <div className="kpi-label">Beyond buffer?</div>
          <div className="kpi-value">Per KM rate applies</div>
          <div className="kpi-sub">Sedan ₹12/km · MUV ₹16/km · SUV ₹22/km · billed transparently</div>
          <span className="kpi-tag lime">No penalty charges</span>
        </div>
      </div>
      
      <div className="section-divider">Choose your destination</div>
    </div>
  );
};

export default CabFareKPIs;

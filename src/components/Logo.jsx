import "./Logo.css";

export default function Logo({ size = "md", tagline = true }) {
  return (
    <span className={`logo logo--${size}`}>
      <span className="logo__word">
        <span className="logo__ina">INA</span>
        <span className="logo__thai">THAI</span>
      </span>
      {tagline && <span className="logo__tag">SPEED MEETS STYLE</span>}
    </span>
  );
}

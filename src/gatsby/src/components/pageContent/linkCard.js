import React from "react";
import PropTypes from "prop-types";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleChevronRight } from "@fortawesome/free-solid-svg-icons";
import { GatsbyImage, getImage } from "gatsby-plugin-image";

import "../../styles/pageContent/linkCard.scss";

/**
 * Renders a clickable card with an image, title and optional subtitle/button.
 * Uses an optimized GatsbyImage when a processed `imageFile` is available,
 * otherwise falls back to a plain <img> using `imageUrl`.
 *
 * @param {Object} props Component props
 * @param {string} props.url Link destination
 * @param {string} props.title Card heading
 * @param {string} [props.subTitle] Optional subtitle text
 * @param {string} props.imageUrl Original image URL (fallback)
 * @param {Object} [props.imageFile] File node with childImageSharp data
 * @param {string} [props.imageAltText] Image alt text
 * @param {string} [props.buttonText] Optional button label
 * @param {string} [props.variation] Layout variation from Strapi
 * @returns {JSX.Element} The rendered link card
 */
export default function LinkCard({
  url,
  title,
  subTitle,
  imageUrl,
  imageFile,
  imageAltText,
  buttonText,
  variation,
}) {
  let wrapClasses = ""; // wrapper is needed for bootstrap layout
  let cardClasses = "card link-card "; // to apply direct to card element

  switch (variation) {
    case "Home33Width":
      wrapClasses += "col-12 col-md-4 home-card-wrapper";
      cardClasses += "";
      break;
    case "Home66Width":
      wrapClasses += "col-12 col-md-8 home-card-wrapper";
      cardClasses += "";
      break;
    case "HomeFullWidth":
      wrapClasses += "col-12 home-card-wrapper";
      cardClasses += "link-card--horz";
      break;
    case "Footer":
      wrapClasses += "col-12 col-lg-6 link-card--footer-wrapper";
      cardClasses += "link-card--footer";
      break;
    case "LandingPage":
      cardClasses += "link-card--horz link-card--landing-page";
      break;
    default:
      cardClasses += "";
      break;
  }
  // Processed image data; only homepage cards query it, so this may be undefined
  const image = getImage(imageFile);

  return (
    <div className={wrapClasses}>
      <a className={cardClasses} href={url}>
        <div className="card-img">
          {/* Serve the optimized image if available, else the original URL */}
          {image ? (
            <GatsbyImage image={image} alt={imageAltText ?? ""} />
          ) : (
            <img src={imageUrl} alt={imageAltText ?? ""} />
          )}
        </div>
        <div className="card-body">
          <h2 className="card-body-header">{title}</h2>
          {subTitle && <div className="card-body-subtitle">{subTitle}</div>}
          {buttonText && (
            <div className="card-button">
              {buttonText} <FontAwesomeIcon icon={faCircleChevronRight} />
            </div>
          )}
        </div>
      </a>
    </div>
  );
}

LinkCard.propTypes = {
  url: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  imageUrl: PropTypes.string.isRequired,
  imageFile: PropTypes.object,
  imageAltText: PropTypes.string,
};

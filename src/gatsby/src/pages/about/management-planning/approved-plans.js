import React, { useState } from "react";
import { graphql, useStaticQuery, Link } from "gatsby";

import Acknowledgment from "../../../components/acknowledgment";
import Breadcrumbs from "../../../components/breadcrumbs";
import Header from "../../../components/header";
import Footer from "../../../components/footer";
import Seo from "../../../components/seo";
import ScrollToTop from "../../../components/scrollToTop";
import NoSearchResults from "../../../components/search/noSearchResults";

import "../../../styles/listPage.scss";
import "../../../styles/staticContent1.scss";
import "../../../styles/pageContent/pageSection.scss";

const PAGE_TITLE = "Approved management plans";
const HEADER_IMAGE_URL =
  "https://nrs.objectstore.gov.bc.ca/kuwyyf/approved_managed_plans_RS_4472_header_6d068633d6.jpg";
const FIND_PLAN_ID = "find-a-management-plan";
const MANAGING_PARKS_URL = "/about/management-planning";
const PLANS_IN_DEVELOPMENT_URL =
  "/about/management-planning/plans-in-development";
const CREATING_PLANS_URL = "/about/management-planning/creating-plans";

const DocumentLink = ({ park }) => {
  const docs = park.managementDocuments;
  const calcYear = (date) => date.split("-").shift();
  const checkRelation = (orcs, orcsSite) => {
    return orcs.toString() === orcsSite.split("-")[0];
  };
  // sorting links based on full link text
  const titles = [];
  docs?.map((doc, index) =>
    doc.sites && doc.sites.length > 0
      ? // display link with siteName if there's a relation with site
        doc.sites.map(
          (site) =>
            checkRelation(park.orcs, site.orcsSiteNumber) &&
            titles.push({
              index: index,
              title: `${park.protectedAreaName} – ${site.siteName} ${doc.documentType?.documentType?.toLowerCase()} (${calcYear(doc.documentDate)})`,
            }),
        )
      : titles.push({
          index: index,
          title: `${park.protectedAreaName} ${doc.documentType?.documentType?.toLowerCase()} (${calcYear(doc.documentDate)})`,
        }),
  );
  titles.sort((a, b) => {
    // compare strings without hyphens and spaces
    const titleA = a.title.replace(/-|\s/g, "").toLowerCase();
    const titleB = b.title.replace(/-|\s/g, "").toLowerCase();
    if (titleA < titleB) {
      return -1;
    }
    if (titleA > titleB) {
      return 1;
    }
    return 0;
  });

  return titles.map((title, index) => (
    <p key={index}>
      <a href={docs[title.index].url} target="_blank" rel="noreferrer">
        {`${title.title} [PDF]`}
      </a>
    </p>
  ));
};

const ApprovedListPage = () => {
  const queryData = useStaticQuery(graphql`
    query {
      allStrapiProtectedArea(
        sort: { slug: ASC }
        filter: {
          managementDocuments: { elemMatch: { publishedAt: { ne: null } } }
        }
      ) {
        nodes {
          orcs
          slug
          protectedAreaName
          managementDocuments {
            url
            documentDate
            documentType {
              documentType
            }
            sites {
              orcsSiteNumber
              siteName
            }
          }
        }
      }
      allStrapiMenu(sort: { order: ASC }, filter: { show: { eq: true } }) {
        nodes {
          strapi_id
          title
          url
          order
          id
          show
          strapi_children {
            id
            title
            url
            order
            show
          }
          strapi_parent {
            id
            title
          }
        }
      }
    }
  `);

  const menuContent = queryData?.allStrapiMenu?.nodes || [];
  const parks = queryData?.allStrapiProtectedArea?.nodes || [];

  const [currentFilter, setCurrentFilter] = useState("All");

  const handleClick = (e) => {
    setCurrentFilter(e.target.value);
  };
  const filtering = (char) =>
    parks.filter((park) => park.slug.charAt(0).toUpperCase() === char);
  const hasResult = filtering(currentFilter).length > 0;
  const filters = [
    "All",
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "G",
    "H",
    "I",
    "J",
    "K",
    "L",
    "M",
    "N",
    "O",
    "P",
    "Q",
    "R",
    "S",
    "T",
    "U",
    "V",
    "W",
    "X",
    "Y",
    "Z",
  ];
  const breadcrumbs = [
    <Link key="1" to="/">
      Home
    </Link>,
    <Link key="2" to="/about">
      About
    </Link>,
    <Link key="3" to={MANAGING_PARKS_URL}>
      Managing parks
    </Link>,
    <div key="4" className="breadcrumb-text">
      {PAGE_TITLE}
    </div>,
  ];

  return (
    <div className="list-page">
      <div className="max-width-override">
        <Header mode="internal" content={menuContent} />
      </div>
      {/* Same header layout as the standard content page (staticContent1) */}
      <div className="static-content--header">
        <div id="main-content" tabIndex={-1} className="page-breadcrumbs">
          <Breadcrumbs breadcrumbs={breadcrumbs} />
        </div>
        <div className="header-image-wrapper">
          <img src={HEADER_IMAGE_URL} alt={PAGE_TITLE} />
        </div>
        <h1 className="header-title">{PAGE_TITLE}</h1>
      </div>
      <div className="static-content-container">
        <div className="page-content-wrapper">
          <p>
            This page provides access to approved management plans in use by BC
            Parks. These documents contain detailed information on the
            strategies we are using to manage hundreds of parks and protected
            areas.
          </p>
          <p>
            Use the <a href={`#${FIND_PLAN_ID}`}>find a management plan tool</a>
            , below, to view a PDF of the plan you are interested in.
          </p>
          <p>
            Not every park or protected area has a management plan. If you have
            reason to believe an area has a plan, but you cannot find one, it
            may be in progress. For information about in-progress plans, see{" "}
            <Link to={PLANS_IN_DEVELOPMENT_URL}>
              management plans in development
            </Link>
            .
          </p>
          <p>
            If you still cannot find information on a plan for the area you are
            interested in, contact us at{" "}
            <a href="mailto:parkinfo@gov.bc.ca">parkinfo@gov.bc.ca</a>. We will
            inquire for information on the area’s management planning status and
            direction.
          </p>

          <div className="page-section">
            <h2 className="page-section-title">About management plans</h2>
            <p>
              A management plan includes detailed information about a park or
              protected area. It provides direction for protecting the area’s
              natural environment, cultural heritage, and recreational
              opportunities.
            </p>
            <p>
              Management plans form a core part of the framework we use to
              manage parks and protected areas. To learn more about management
              plans and the role they play in our management framework, see the{" "}
              <Link to={MANAGING_PARKS_URL}>managing parks</Link> page.
            </p>
            <p>
              The management planning process includes engagement with First
              Nations, interested organizations, and the public. For information
              on this process, see the{" "}
              <Link to={CREATING_PLANS_URL}>creating management plans</Link>{" "}
              page.
            </p>
          </div>

          <div className="page-section" id={FIND_PLAN_ID}>
            <h2 className="page-section-title">Find a management plan</h2>
            <p>
              Click on the letters below to filter the alphabetical list of all
              approved management plans. Once you have found the plan you are
              looking for, click on the link to open the PDF in a new tab.
            </p>
            <div className="filters">
              {filters.map((filter, index) => (
                <button
                  key={index}
                  value={filter}
                  aria-label={filter}
                  onClick={(e) => handleClick(e, filter)}
                  className={`btn btn-selected--${
                    currentFilter === filter ? "true" : "false"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>

            <div className="lists">
              {currentFilter === "All" ? (
                filters.map((filter, index) => (
                  <div key={index} className="list">
                    {filter !== "All" && <h3>{filter}</h3>}
                    {filtering(filter).map((park, index) => (
                      <DocumentLink park={park} key={index} />
                    ))}
                  </div>
                ))
              ) : (
                <div className="list">
                  <h3>{currentFilter}</h3>
                  {hasResult ? (
                    filtering(currentFilter).map((park, index) => (
                      <DocumentLink park={park} key={index} />
                    ))
                  ) : (
                    <NoSearchResults page="approved" />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <Acknowledgment />
      <ScrollToTop />
      <Footer />
    </div>
  );
};

export default ApprovedListPage;

export const Head = () => (
  <Seo
    title={PAGE_TITLE}
    image={HEADER_IMAGE_URL}
    description="Get access to BC Parks management plans. These PDF documents provide detailed information on the strategies we are using to manage parks and protected areas."
  />
);

import React from 'react'
import qs from 'query-string'
import classNames from 'classnames'
import Count from './Count'

import styles from '../styles/Tally.css'
import { redirectionHandler } from '../util/badgeRedirection'
import { logoUrl } from '../util/assets'

const RETRACTED_LEMMAS = ['retract', 'withdraw', 'remove']

const noticesFilter = status => {
  for (const retractedLemma of RETRACTED_LEMMAS) {
    if (status && status.toLowerCase().includes(retractedLemma)) {
      return false
    }
  }
  return true
}

const retractionFilter = status => {
  for (const retractedLemma of RETRACTED_LEMMAS) {
    if (status && status.toLowerCase().includes(retractedLemma)) {
      return true
    }
  }
  return false
}

const isNonZero = ({ tally, notices, showCites }) => {
  const hasNotices = Array.isArray(notices) && notices.length > 0
  const hasCites = tally && (tally.total > 0 || tally.citingPublications > 0)

  if (!showCites) {
    return hasNotices
  }

  return hasNotices || hasCites
}

const Tally = ({
  source, campaign, autologin, rewardfulID,
  tally, forceCollapse, showLabels, notices,
  small = false, horizontal = false, isBadge = false, showZero = true,
  showLogo = true, showTotal = true, showCites = true, useTestEnv = false,
  verticalCompact = false,
  showRetractions = true,
  showNotices = true
}) => {
  const params = {
    utm_medium: isBadge ? 'badge' : 'plugin',
    utm_source: source || 'generic',
    utm_campaign: campaign || isBadge ? 'badge' : 'plugin'
  }

  if (autologin) {
    params.autologin = autologin
  }

  if (rewardfulID) {
    params.via = rewardfulID
  }

  const sciteBaseUrl = useTestEnv ? 'https://staging.scite.ai' : 'https://scite.ai'

  const queryString = qs.stringify(params)

  const mainContainerClasses = classNames(styles.mainContainer, {
    [styles.showMainContainer]: showZero || isNonZero({ tally, notices, showCites }),
    [styles.hideMainContainer]: !showZero && (!tally || !isNonZero({ tally, notices, showCites })),
    [styles.forceCollapse]: (!showZero && forceCollapse) && tally.total === 0 && tally.citingPublications === 0
  })

  const classes = {
    tally: classNames('scite-tally', styles.tally, {
      [styles.horizontal]: horizontal,
      [styles.small]: small && horizontal,
      [styles.show]: showZero ? tally : isNonZero({ tally, notices, showCites }),
      [styles.badgeTally]: isBadge,
      [styles.verticalTally]: verticalCompact
    })
  }

  const citingPublications = (tally && tally.citingPublications && tally.citingPublications.toLocaleString()) || 0
  const supporting = (tally && tally.supporting && tally.supporting.toLocaleString()) || 0
  const contrasting = (tally && tally.contradicting && tally.contradicting.toLocaleString()) || 0
  const mentioning = (tally && tally.mentioning && tally.mentioning.toLocaleString()) || 0

  const noticeList = Array.isArray(notices) ? notices : []
  const retractionNotices = noticeList.filter(retractionFilter)
  const editorialNotices = noticeList.filter(noticesFilter)
  const retractionsCount = retractionNotices.length.toLocaleString() || 0
  const noticeCount = editorialNotices.length.toLocaleString() || 0

  const handleClick = (event) => {
    const url = `${sciteBaseUrl}/reports/${tally && tally.doi}?${queryString}`
    redirectionHandler(url, event)
  }

  const Counters = () => (
    <>
      {showCites && showTotal && <Count type='publications' count={citingPublications} horizontal={horizontal} showLabels={showLabels} small={small} verticalCompact={verticalCompact} />}

      {verticalCompact && <div className={styles.separator} />}
      {showCites && <Count type='supporting' count={supporting} horizontal={horizontal} showLabels={showLabels} small={small} verticalCompact={verticalCompact} />}

      {verticalCompact && <div className={styles.separator} />}
      {showCites && <Count type='mentioning' count={mentioning} horizontal={horizontal} showLabels={showLabels} small={small} verticalCompact={verticalCompact} />}

      {verticalCompact && <div className={styles.separator} />}
      {showCites && <Count type='contrasting' count={contrasting} horizontal={horizontal} showLabels={showLabels} small={small} verticalCompact={verticalCompact} />}

      {(verticalCompact && retractionsCount > 0 && showRetractions) && <div className={styles.separator} />}
      {(retractionsCount > 0 && showRetractions) && <Count type='retractions' count={retractionsCount} horizontal={horizontal} showLabels={showLabels} small={small} verticalCompact={verticalCompact} />}

      {(verticalCompact && noticeCount > 0 && showNotices) && <div className={styles.separator} />}
      {(noticeCount > 0 && showNotices) && <Count type='notices' count={noticeCount} horizontal={horizontal} showLabels={showLabels} small={small} verticalCompact={verticalCompact} />}
    </>
  )

  const TallyContent = () => (
    <>
      {(!horizontal && showLogo && !verticalCompact) && (
        <img
          className={classNames(styles.logo, {
            [styles.logoSmall]: small
          })}
          src={logoUrl()}
          alt='Scite logo on extension'
        />
      )}

      <Counters />
    </>
  )

  return (
    <div
      id='scite-tally-container'
      className={mainContainerClasses}
      onClick={handleClick}
    >
      <div id='scite-inner-tally-container-styling-component' />

      <div
        id='scite-inner-tally-container'
        className={classes.tally}
      >
        <TallyContent />
      </div>
    </div>
  )
}

export default Tally
